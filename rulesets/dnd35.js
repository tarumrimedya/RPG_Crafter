/**
 * ============================================================================
 * D&D 3.5e Official RAW Ruleset Plugin (`rulesets/dnd35.js`)
 * ============================================================================
 * Pluggable System Physics & Canonical Taxonomies for the system-agnostic
 * V3 Rule Block Engine (`RuleEngine`) and V3 Studio (`Rule Crafter`).
 *
 * Isolates all D&D 3.5e system constants and laws:
 *   - 6 Core Abilities & 40 Canonical Skills (36 PHB + 4 Subsystem)
 *   - 25 Bonus Types & Official RAW Stacking Laws
 *   - 21 Damage & Energy Types (replacing legacy `dt-*` DB cards)
 *   - 9 Creature Sizes, AC/Attack, Grapple & Hide Size Modifiers
 *   - Skill Rank Caps/Costs, Iterative BAB, Save Progressions & Grapple Math
 *   - Base Armor/Shield & Core Class Proficiency Reference Tables
 * ============================================================================
 */
(function (root) {
  'use strict';

  const _core = (root && root.D20Core)
    || (typeof require === 'function' ? (() => {
      try { return require('./_d20_core.js'); } catch (_) {
        try { return require('./rulesets/_d20_core.js'); } catch (__) { return null; }
      }
    })() : null);

  const ABILITIES = _core.ABILITIES;

  const SKILLS = [
    ['Appraise', 'int'],
    ['Autohypnosis', 'wis'],
    ['Balance', 'dex'],
    ['Bluff', 'cha'],
    ['Climb', 'str'],
    ['Concentration', 'con'],
    ['Craft', 'int'],
    ['Decipher Script', 'int'],
    ['Diplomacy', 'cha'],
    ['Disable Device', 'int'],
    ['Disguise', 'cha'],
    ['Escape Artist', 'dex'],
    ['Forgery', 'int'],
    ['Gather Information', 'cha'],
    ['Handle Animal', 'cha'],
    ['Heal', 'wis'],
    ['Hide', 'dex'],
    ['Intimidate', 'cha'],
    ['Jump', 'str'],
    ['Knowledge', 'int'],
    ['Knowledge (Psionics)', 'int'],
    ['Listen', 'wis'],
    ['Move Silently', 'dex'],
    ['Open Lock', 'dex'],
    ['Perform', 'cha'],
    ['Profession', 'wis'],
    ['Psicraft', 'int'],
    ['Ride', 'dex'],
    ['Search', 'int'],
    ['Sense Motive', 'wis'],
    ['Sleight of Hand', 'dex'],
    ['Speak Language', 'int'],
    ['Spellcraft', 'int'],
    ['Spot', 'wis'],
    ['Survival', 'wis'],
    ['Swim', 'str'],
    ['Truespeak', 'int'],
    ['Tumble', 'dex'],
    ['Use Magic Device', 'cha'],
    ['Use Psionic Device', 'cha'],
    ['Use Rope', 'dex']
  ];

  const BONUS_TYPES = [
    { id: 'Untyped', stacks: true },
    { id: 'Dodge', stacks: true, lostFF: true },
    { id: 'Circumstance', stacks: true },
    { id: 'Penalty', stacks: true },
    { id: 'Racial', stacks: true },
    { id: 'Synergy', stacks: true },
    { id: 'Enhancement' },
    { id: 'Luck' },
    { id: 'Morale' },
    { id: 'Sacred' },
    { id: 'Profane' },
    { id: 'Insight' },
    { id: 'Competence' },
    { id: 'Resistance' },
    { id: 'Deflection' },
    { id: 'Alchemical' },
    { id: 'Inherent', cap: 5 },
    { id: 'Armor' },
    { id: 'Armor Enhancement' },
    { id: 'Shield' },
    { id: 'Shield Enhancement' },
    { id: 'Natural Armor' },
    { id: 'Natural Armor Enhancement' },
    { id: 'Size' },
    { id: 'Exalted' },
    { id: 'Perfection' }
  ];

  // Canonical 21 D&D 3.5e Damage & Energy Types (migrated from legacy `dt-*` DB entries)
  const DAMAGE_TYPE_DEFS = [
    { id: 'slashing', name: 'Slashing', category: 'physical' },
    { id: 'piercing', name: 'Piercing', category: 'physical' },
    { id: 'bludgeoning', name: 'Bludgeoning', category: 'physical' },
    { id: 'piercing-or-slashing', name: 'Piercing or Slashing', category: 'compound' },
    { id: 'piercing-or-bludgeoning', name: 'Piercing or Bludgeoning', category: 'compound' },
    { id: 'slashing-or-bludgeoning', name: 'Slashing or Bludgeoning', category: 'compound' },
    { id: 'piercing-bludgeoning-and-slashing', name: 'Piercing, Bludgeoning and Slashing', category: 'compound' },
    { id: 'fire', name: 'Fire', category: 'energy' },
    { id: 'cold', name: 'Cold', category: 'energy' },
    { id: 'acid', name: 'Acid', category: 'energy' },
    { id: 'electricity', name: 'Electricity', category: 'energy' },
    { id: 'sonic', name: 'Sonic', category: 'energy' },
    { id: 'force', name: 'Force', category: 'energy' },
    { id: 'holy', name: 'Holy', category: 'aligned' },
    { id: 'unholy', name: 'Unholy', category: 'aligned' },
    { id: 'positive', name: 'Positive', category: 'energy', aliases: ['Positive Energy'] },
    { id: 'negative', name: 'Negative', category: 'energy', aliases: ['Negative Energy'] },
    { id: 'divine', name: 'Divine', category: 'special' },
    { id: 'precision', name: 'Precision', category: 'special' },
    { id: 'vile', name: 'Vile', category: 'aligned' },
    { id: 'nonlethal', name: 'Nonlethal', category: 'special', aliases: ['Non-lethal'] },
    { id: 'untyped', name: 'Untyped', category: 'special' },
    { id: 'healing', name: 'Healing', category: 'healing' },
    { id: 'repair', name: 'Repair', category: 'healing' }
  ];

  const DAMAGE_TYPES = [
    'Slashing', 'Piercing', 'Bludgeoning',
    'Fire', 'Cold', 'Acid', 'Electricity', 'Sonic', 'Force',
    'Holy', 'Unholy', 'Positive', 'Negative', 'Divine',
    'Precision', 'Vile', 'Nonlethal', 'Untyped', 'Healing', 'Repair'
  ];

  const ENERGY_TYPES = ['Fire', 'Cold', 'Acid', 'Electricity', 'Sonic', 'Force'];

  const CREATURE_SIZES = _core.CREATURE_SIZES;

  const SIZE_AC_ATTACK_MODS = _core.SIZE_AC_ATTACK_MODS;

  const SIZE_GRAPPLE_MODS = {
    Fine: -16, Diminutive: -12, Tiny: -8, Small: -4, Medium: 0, Large: 4, Huge: 8, Gargantuan: 12, Colossal: 16
  };

  const SIZE_HIDE_MODS = {
    Fine: 16, Diminutive: 12, Tiny: 8, Small: 4, Medium: 0, Large: -4, Huge: -8, Gargantuan: -12, Colossal: -16
  };

  const SRD_ARMORS = {
    'padded': { armor: 1, maxDex: 8, acp: 0, type: 'Light' },
    'leather': { armor: 2, maxDex: 6, acp: 0, type: 'Light' },
    'leather armor': { armor: 2, maxDex: 6, acp: 0, type: 'Light' },
    'studded leather': { armor: 3, maxDex: 5, acp: -1, type: 'Light' },
    'studded leather armor': { armor: 3, maxDex: 5, acp: -1, type: 'Light' },
    'chain shirt': { armor: 4, maxDex: 4, acp: -2, type: 'Light' },
    'hide': { armor: 3, maxDex: 4, acp: -3, type: 'Medium' },
    'hide armor': { armor: 3, maxDex: 4, acp: -3, type: 'Medium' },
    'scale mail': { armor: 4, maxDex: 3, acp: -4, type: 'Medium' },
    'chainmail': { armor: 5, maxDex: 2, acp: -5, type: 'Medium' },
    'breastplate': { armor: 5, maxDex: 3, acp: -4, type: 'Medium' },
    'splint mail': { armor: 6, maxDex: 0, acp: -7, type: 'Heavy' },
    'banded mail': { armor: 6, maxDex: 1, acp: -6, type: 'Heavy' },
    'half-plate': { armor: 7, maxDex: 0, acp: -7, type: 'Heavy' },
    'full plate': { armor: 8, maxDex: 1, acp: -6, type: 'Heavy' }
  };

  const SRD_SHIELDS = {
    'buckler': { shield: 1, maxDex: null, acp: -1 },
    'light wooden shield': { shield: 1, maxDex: null, acp: -1 },
    'light steel shield': { shield: 1, maxDex: null, acp: -1 },
    'light shield': { shield: 1, maxDex: null, acp: -1 },
    'heavy wooden shield': { shield: 2, maxDex: null, acp: -2 },
    'heavy steel shield': { shield: 2, maxDex: null, acp: -2 },
    'heavy shield': { shield: 2, maxDex: null, acp: -2 },
    'tower shield': { shield: 4, maxDex: 2, acp: -10 }
  };

  const CLASS_PROFICIENCIES = {
    'fighter': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: true } },
    'barbarian': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'paladin': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: false } },
    'ranger': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: true, tower: false } },
    'cleric': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: false } },
    'druid': { weapons: { simple: false, martial: false, specific: ['club', 'dagger', 'dart', 'quarterstaff', 'scimitar', 'sickle', 'shortspear', 'sling', 'spear'] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'rogue': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'rapier', 'sap', 'shortbow', 'short sword'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'rogue (adventurer variant)': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'rapier', 'sap', 'shortbow', 'short sword'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'bloodstorm blade': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'bard': { weapons: { simple: true, martial: false, specific: ['longsword', 'rapier', 'sap', 'short sword', 'shortbow', 'whip'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: true, tower: false } },
    'monk': { weapons: { simple: false, martial: false, specific: ['club', 'crossbow', 'light crossbow', 'heavy crossbow', 'dagger', 'handaxe', 'javelin', 'kama', 'nunchaku', 'quarterstaff', 'sai', 'shuriken', 'siangham', 'sling', 'unarmed strike'] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'sorcerer': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'wizard': { weapons: { simple: false, martial: false, specific: ['club', 'dagger', 'heavy crossbow', 'light crossbow', 'quarterstaff'] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'warlock': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'crusader': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: false } },
    'swordsage': { weapons: { simple: true, martial: false, specific: ['light crossbow', 'heavy crossbow', 'shortbow', 'composite shortbow'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'warblade': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'duskblade': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'knight': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: true } },
    'warmage': { weapons: { simple: true, martial: false, specific: ['light repeating crossbow'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: true, tower: false } },
    'beguiler': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'rapier', 'shortbow', 'short sword'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'scout': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'sap', 'shortbow', 'short sword'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'swashbuckler': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'hexblade': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'favored soul': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'spellthief': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'rapier', 'shortbow', 'short sword'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'psion': { weapons: { simple: false, martial: false, specific: ['club', 'dagger', 'heavy crossbow', 'light crossbow', 'quarterstaff', 'shortspear'] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'psychic warrior': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: false } },
    'soulknife': { weapons: { simple: true, martial: false, specific: ['mind blade'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'wilder': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } }
  };

  const STAT_SWAP_TARGET_GROUPS = [
    ['Attack Rolls', [
      ['atk.melee.abilityMod', 'Melee Attack Ability (Default: STR)', 'str'],
      ['atk.ranged.abilityMod', 'Ranged Attack Ability (Default: DEX)', 'dex'],
      ['atk.thrown.abilityMod', 'Thrown Weapon Attack Ability (Default: DEX)', 'dex'],
      ['atk.touch.abilityMod', 'Touch Attack Ability (Default: STR / DEX)', 'dex'],
      ['grapple.abilityMod', 'Grapple / Combat Maneuver Ability (Default: STR)', 'str']
    ]],
    ['Damage Rolls', [
      ['dmg.melee.abilityMod', 'Melee Damage Ability (Default: STR)', 'str'],
      ['dmg.ranged.abilityMod', 'Ranged / Thrown Damage Ability (Default: None / STR)', 'str']
    ]],
    ['Saving Throws', [
      ['save.fort.abilityMod', 'Fortitude Save Ability (Default: CON)', 'con'],
      ['save.ref.abilityMod', 'Reflex Save Ability (Default: DEX)', 'dex'],
      ['save.will.abilityMod', 'Will Save Ability (Default: WIS)', 'wis']
    ]],
    ['Defense & Vitals', [
      ['ac.abilityMod', 'Armor Class Ability (Default: DEX)', 'dex'],
      ['initiative.abilityMod', 'Initiative Ability (Default: DEX)', 'dex'],
      ['hp.abilityMod', 'Hit Points per HD Ability (Default: CON)', 'con']
    ]],
    ['Skills & Concentration', [
      ['concentration.abilityMod', 'Concentration Ability (Default: CON)', 'con'],
      ['choice.skill.1.abilityMod', 'Chosen Skill (@Choice) Key Ability', 'wis']
    ].concat(SKILLS.map(function (s) {
      const skSlug = String(s[0]).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      return ['skill.' + skSlug + '.abilityMod', s[0] + ' Skill Ability (Default: ' + String(s[1]).toUpperCase() + ')', s[1]];
    }))],
    ['Core Scaling & Spellcasting', [
      ['bab', 'Base Attack Bonus (Default: Class BAB)', 'bab'],
      ['spell.dc.abilityMod', 'Spell Save DC Key Ability', 'wis'],
      ['spell.bonusSlots.abilityMod', 'Bonus Spells Key Ability', 'wis']
    ]]
  ];

  const STAT_SWAP_SOURCES = [
    ['str', 'STR Modifier (@strMod)'],
    ['dex', 'DEX Modifier (@dexMod)'],
    ['con', 'CON Modifier (@conMod)'],
    ['int', 'INT Modifier (@intMod)'],
    ['wis', 'WIS Modifier (@wisMod)'],
    ['cha', 'CHA Modifier (@chaMod)'],
    ['0.5*str', '½× STR Modifier'],
    ['0.5*dex', '½× DEX Modifier'],
    ['0.5*int', '½× INT Modifier'],
    ['0.5*wis', '½× WIS Modifier'],
    ['0.5*cha', '½× CHA Modifier'],
    ['1.5*str', '1.5× STR Modifier'],
    ['1.5*dex', '1.5× DEX Modifier'],
    ['choice.abilityMod', 'Chosen Ability Modifier (@Choice)'],
    ['@level', 'Character Level / Total HD (@level)'],
    ['@classLevel', 'Class Level (@classLevel)'],
    ['@cl', 'Caster Level (@cl)']
  ];

  const STAT_SWAP_OPS = [
    ['max', 'Higher Of A or B (May Use B Instead of A)'],
    ['replace', 'Replace A with B (Always Use B)'],
    ['add', 'Add B Alongside A (A + B)']
  ];

  const STAT_SWAP_SCOPES = [
    ['all', 'All Applicable Rolls (Unconditional)'],
    ['finessable', 'Light & Finesse Weapons (Light, Rapier, Whip, Spiked Chain)'],
    ['simple_or_natural', 'Simple & Natural Weapons (Intuitive Attack)'],
    ['thrown', 'Thrown Weapons Only (Brutal / Power Throw)'],
    ['bow_or_crossbow', 'Bows & Crossbows Only'],
    ['chosen_weapon', 'Chosen Weapon (@Choice)'],
    ['one_handed_or_light', 'One-Handed & Light Weapons (Melee or Ranged)'],
    ['discipline_weapons', 'Shadow Hand / Discipline Weapons (In Stance)'],
    ['light_or_no_armor', 'In Light or No Armor'],
    ['not_flat_footed', 'While Not Flat-Footed'],
    ['mind_affecting', 'vs. Mind-Affecting Effects Only']
  ];

  const RULE_SWITCH_FLAGS = [
    ['noAutoFailFortSaveOnNat1', 'Do Not Auto-Fail Fortitude Save on Natural 1'],
    ['shieldToTouchAc', 'Shield AC Bonus Applies to Touch AC'],
    ['monkeyGrip', 'Wield +1 Size Larger Weapons at -2 Attack (Monkey Grip)'],
    ['naturalSpell', 'Cast Spells While in Wild Shape (Natural Spell)'],
    ['uncannyDodge', 'Retain DEX Bonus to AC When Flat-Footed (Uncanny Dodge)'],
    ['ignoreArmorSpeedPenalty', 'Ignore Medium/Heavy Armor Speed Reduction'],
    ['oneHandedOffHandAsLight', 'Treat One-Handed Off-Hand Weapon as Light (Oversized TWF)'],
    ['tacticalSlider', 'Enable Tactical Combat Slider (Power Attack / Expertise / Manyshot)'],
    ['powerAttackPenaltyToAc', 'Shift Power Attack Penalty to AC on Charge (Heedless Charge)'],
    ['unlockSpellMatrix', 'Unlock Spell Matrix Preparation & Swift Release'],
    ['unlockContingency', 'Unlock Contingency & Craft Contingent Spell'],
    ['keen', 'Keen (Doubles Weapon Critical Threat Range)'],
    ['freedomOfMovement', 'Freedom of Movement (Ignore Paralysis / Grapple / Difficult Terrain)'],
    ['extraAttackFullAttack', '+1 Extra Attack on Full Attack (Haste / Speed)'],
    ['seeInvisibility', 'See Invisibility (Detect Invisible & Ethereal)'],
    ['trueSeeing', 'True Seeing (See Through Illusions & Darkness)'],
    ['babEqualsLevel', 'Base Attack Bonus Equals Character Level (Divine Power)']
  ];

  const RULE_SWITCH_PARAMS_SCHEMA = {
    powerAttackPenaltyToAc: {
      when: { type: 'string', enum: ['charging'], default: 'charging' },
      minPowerAttack: { type: 'number', min: 1, default: 5 }
    }
  };

  // Declarative Defense & Saves strip registry: maps engine ruleFlags -> Calm Defense chips (pluggable per ruleset)
  const DEFENSE_FLAG_REGISTRY = [
    { flag: 'immuneFear', id: 'flag_fear', immKey: 'fear', label: 'Imm: Fear', title: 'Immunity: Fear', tone: 'is-immune', note: '' },
    { flag: 'immuneMindAffecting', id: 'flag_mind-affecting', immKey: 'mind-affecting', label: 'Imm: Mind-Aff.', title: 'Immunity: Mind-Affecting', tone: 'is-immune', note: '' },
    { flag: 'immuneCharm', id: 'flag_charm', immKey: 'charm', label: 'Imm: Charm', title: 'Immunity: Charm', tone: 'is-immune', note: '' },
    { flag: 'immunePoison', id: 'flag_poison', immKey: 'poison', label: 'Imm: Poison', title: 'Immunity: Poison', tone: 'is-immune', note: '' },
    { flag: 'immuneDisease', id: 'flag_disease', immKey: 'disease', label: 'Imm: Disease', title: 'Immunity: Disease', tone: 'is-immune', note: '' },
    { flag: 'immuneDeathEffects', id: 'flag_death', immKey: 'death', label: 'Imm: Death', title: 'Immunity: Death Effects', tone: 'is-immune', note: '' },
    { flag: 'immuneParalysis', id: 'flag_paralysis', immKey: 'paralysis', label: 'Imm: Paralysis', title: 'Immunity: Paralysis', tone: 'is-immune', note: '' },
    { flag: 'immuneSleep', id: 'flag_sleep', immKey: 'sleep', label: 'Imm: Sleep', title: 'Immunity: Sleep', tone: 'is-immune', note: '' },
    { flag: 'immuneMagicMissile', id: 'flag_magic_missile', immKey: 'magic_missile', label: 'Imm: Magic Missile', title: 'Immunity: Magic Missile', tone: 'is-immune', note: 'Negates Magic Missile attacks.' },
    { flag: 'freedomOfMovement', id: 'flag_freedom_of_movement', immKey: 'freedom_of_movement', label: 'Freedom of Mov.', title: 'Freedom of Movement', tone: 'is-immune', note: 'Automatically succeed on grapple and Escape Artist checks; ignore paralysis, magical movement impediments, and underwater movement penalties.' },
    { flag: 'improvedEvasion', id: 'flag_improved_evasion', label: 'Improved Evasion', title: 'Improved Evasion', tone: 'is-immune', note: 'Take no damage on successful Reflex save and only half damage on a failed save (Light or No Armor).' },
    { flag: 'evasion', id: 'flag_evasion', supersededBy: 'improvedEvasion', label: 'Evasion', title: 'Evasion', tone: 'is-immune', note: 'Take no damage instead of half on a successful Reflex save (Light or No Armor).' },
    { flag: 'noAutoFailFortSaveOnNat1', id: 'flag_fort_no_nat1', label: 'Fort: No Nat 1', title: 'No Auto-Fail on Fortitude Nat 1', tone: 'is-rule', note: 'A natural 1 on a Fortitude saving throw is not an automatic failure.' },
    { flag: 'improvedUncannyDodge', id: 'flag_improved_uncanny_dodge', label: 'Imp. Uncanny Dodge', title: 'Improved Uncanny Dodge', tone: 'is-rule', note: 'Cannot be flanked except by a Rogue at least 4 levels higher.' },
    { flag: 'uncannyDodge', id: 'flag_uncanny_dodge', label: 'Uncanny Dodge', title: 'Uncanny Dodge', tone: 'is-rule', note: 'Retain Dexterity bonus to AC even when caught flat-footed or struck by an invisible attacker.' },
    { flag: 'shieldToTouchAc', id: 'flag_shield_touch_ac', label: 'Shield → Touch', title: 'Shield Bonus to Touch AC', tone: 'is-rule', note: 'Apply shield bonus to AC against touch attacks.' },
    { flag: 'trueSeeing', id: 'flag_true_seeing', senseKey: 'true seeing', icon: '👁️', label: '👁️ True Seeing', title: 'True Seeing', tone: 'is-sense', note: 'See all things as they actually are through illusions, darkness, and invisibility.' },
    { flag: 'seeInvisibility', id: 'flag_see_invisibility', supersededBy: 'trueSeeing', senseKey: 'see invisibility', icon: '👁️', label: '👁️ See Invisibility', title: 'See Invisibility', tone: 'is-sense', note: 'See creatures or objects that are invisible or ethereal.' }
  ];

  // Canonical D&D 3.5e Metamagic Transforms (PHB p.88-102, Rules Compendium)
  const METAMAGIC_TRANSFORMS = {
    empower:    { id: 'empower',    label: 'Empower (x1.5 Variable)',       shortLabel: 'Empowered',   defaultSlotAdj: 2, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: 'empower',  durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    maximize:   { id: 'maximize',   label: 'Maximize Dice',                 shortLabel: 'Maximized',   defaultSlotAdj: 3, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: 'maximize', durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    quicken:    { id: 'quicken',    label: 'Quicken (Swift Action)',        shortLabel: 'Quickened',   defaultSlotAdj: 4, variableSlot: false, raisesSaveDc: false, actionOverride: 'Swift Action', damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1, notes: 'PHB p.98 Free Action (1/round), errata Swift Action (Rules Compendium)' },
    extend:     { id: 'extend',     label: 'Extend (x2 Duration)',          shortLabel: 'Extended',    defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 2, rangeMultiplier: 1, areaMultiplier: 1 },
    persistent: { id: 'persistent', label: 'Persistent (24h)',              shortLabel: 'Persistent',  defaultSlotAdj: 6, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, durationOverride: '24 hours', rangeMultiplier: 1, areaMultiplier: 1 },
    enlarge:    { id: 'enlarge',    label: 'Enlarge (x2 Range)',            shortLabel: 'Enlarged',    defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 2, areaMultiplier: 1 },
    widen:      { id: 'widen',      label: 'Widen (x2 Area)',               shortLabel: 'Widened',     defaultSlotAdj: 3, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 2 },
    twin:       { id: 'twin',       label: 'Twin Spell',                    shortLabel: 'Twinned',     defaultSlotAdj: 4, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    splitRay:   { id: 'splitRay',   label: 'Split Ray (+1 Ray)',            shortLabel: 'Split Ray',   defaultSlotAdj: 2, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    chain:      { id: 'chain',      label: 'Chain Secondary Targets',       shortLabel: 'Chained',     defaultSlotAdj: 3, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    heighten:   { id: 'heighten',   label: 'Heighten (+Save DC / Level)',   shortLabel: 'Heightened',  defaultSlotAdj: 0, variableSlot: true,  raisesSaveDc: true,  actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    energySub:  { id: 'energySub',  label: 'Energy Substitution',           shortLabel: 'Energy Sub',  defaultSlotAdj: 0, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    pierceRes:  { id: 'pierceRes',  label: 'Pierce Energy Resistance',      shortLabel: 'Searing',     defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    silent:     { id: 'silent',     label: 'Silent (No Verbal)',            shortLabel: 'Silent',      defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    still:      { id: 'still',      label: 'Still (No Somatic)',            shortLabel: 'Still',       defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 }
  };

  const METAMAGIC_RULES = {
    maxSpellLevel: 9,
    domainUsesBaseLevelForEligibility: true,
    spontaneousCastingTimeFullRound: true,
    spontaneousRodFullRound: true,
    maxRodsPerSpell: 1,
    quickenExemptFromSpontaneousFullRound: true,
    quickenAction: 'Swift Action'
  };

  // PHB p.93/97: An empowered, maximized spell gains the separate benefits of each feat:
  // the maximum result plus one-half the normally rolled result.
  function resolveMetamagicDamageMode(transforms) {
    const set = new Set((Array.isArray(transforms) ? transforms : []).map(t => String(t || '').trim()));
    const hasMax = set.has('maximize');
    const hasEmp = set.has('empower');
    if (hasMax && hasEmp) return 'maximize_and_empower';
    if (hasMax) return 'maximize';
    if (hasEmp) return 'empower';
    return 'normal';
  }

  // Canonical V3 Casting Known-Source contract (Sprint E5 — Epic B)
  const CASTING_KNOWN_SOURCES = ['spellbook', 'fullList', 'knownList'];
  const SPELLBOOK_SOURCES = ['levelUp', 'scribed', 'scroll', 'mastery'];
  const DEFAULT_KNOWN_SOURCE_BY_CLASS_ID = {
    'cls-wizard': 'spellbook',
    'cls-wu-jen': 'spellbook',
    'cls-archivist': 'spellbook',
    'cls-cleric': 'fullList',
    'cls-cleric-cloistered-variant': 'fullList',
    'cls-druid': 'fullList',
    'cls-paladin': 'fullList',
    'cls-ranger': 'fullList',
    'cls-blackguard': 'fullList',
    'cls-adept-npc': 'fullList',
    'cls-sorcerer': 'knownList',
    'cls-bard': 'knownList',
    'cls-assassin': 'knownList',
    'cls-beguiler': 'fullList',
    'cls-warmage': 'fullList',
    'cls-dread-necromancer': 'fullList',
    'cls-duskblade': 'knownList',
    'cls-favored-soul': 'knownList'
  };

  function resolveCastingKnownSource(clsDef) {
    if (!clsDef || typeof clsDef !== 'object') return null;
    const sc = clsDef.spellcasting || clsDef.casting || clsDef.progression?.spellcastingChassis || null;
    if (sc && typeof sc.knownSource === 'string' && CASTING_KNOWN_SOURCES.includes(sc.knownSource)) {
      return sc.knownSource;
    }
    const id = String(clsDef.id || '').toLowerCase().trim();
    if (id && DEFAULT_KNOWN_SOURCE_BY_CLASS_ID[id]) return DEFAULT_KNOWN_SOURCE_BY_CLASS_ID[id];
    const nameLow = String(clsDef.name || '').toLowerCase().trim();
    if (/\b(wizard|wu jen|archivist)\b/.test(nameLow)) return 'spellbook';
    if (/\b(cleric|druid|paladin|ranger|blackguard|adept|healer|spirit shaman)\b/.test(nameLow)) return 'fullList';
    if (sc && sc.type && sc.type !== 'none') {
      if (sc.spontaneous) return 'knownList';
      if (String(sc.type).toLowerCase() === 'divine') return 'fullList';
      if (String(sc.type).toLowerCase() === 'arcane') return 'spellbook';
      return 'knownList';
    }
    return null;
  }

  // Official D&D 3.5e Divine Spontaneous Casting Rules & Target Tables (PHB p. 32 Cleric, p. 35 Druid)
  const DIVINE_SPONTANEOUS_CLASS_RULES = {
    'cls-cleric': { kind: 'cleric_energy', minLevel: 0, maxLevel: 9, allowDomainSlot: false },
    'cls-cleric-cloistered-variant': { kind: 'cleric_energy', minLevel: 0, maxLevel: 9, allowDomainSlot: false },
    'cls-cloistered-cleric': { kind: 'cleric_energy', minLevel: 0, maxLevel: 9, allowDomainSlot: false },
    'cls-druid': { kind: 'druid_sna', minLevel: 1, maxLevel: 9, allowDomainSlot: false }
  };

  const DIVINE_SPONTANEOUS_TABLES = {
    cure: [
      { level: 0, id: 'spl-cure-minor-wounds', name: 'Cure Minor Wounds', shortPrefix: 'Cure', diceCount: 0, capMult: 0, flat: 1, effectType: 'heal', icon: '💚', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 1, id: 'spl-cure-light-wounds', name: 'Cure Light Wounds', shortPrefix: 'Cure', diceCount: 1, capMult: 5, effectType: 'heal', icon: '💚', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 2, id: 'spl-cure-moderate-wounds', name: 'Cure Moderate Wounds', shortPrefix: 'Cure', diceCount: 2, capMult: 10, effectType: 'heal', icon: '💚', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 3, id: 'spl-cure-serious-wounds', name: 'Cure Serious Wounds', shortPrefix: 'Cure', diceCount: 3, capMult: 15, effectType: 'heal', icon: '💚', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 4, id: 'spl-cure-critical-wounds', name: 'Cure Critical Wounds', shortPrefix: 'Cure', diceCount: 4, capMult: 20, effectType: 'heal', icon: '💚', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 5, id: 'spl-mass-cure-light-wounds', name: 'Mass Cure Light Wounds', shortPrefix: 'M.Cure', diceCount: 1, capMult: 25, effectType: 'heal', icon: '💚', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 6, id: 'spl-mass-cure-moderate-wounds', name: 'Mass Cure Moderate Wounds', shortPrefix: 'M.Cure', diceCount: 2, capMult: 30, effectType: 'heal', icon: '💚', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 7, id: 'spl-mass-cure-serious-wounds', name: 'Mass Cure Serious Wounds', shortPrefix: 'M.Cure', diceCount: 3, capMult: 35, effectType: 'heal', icon: '💚', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 8, id: 'spl-mass-cure-critical-wounds', name: 'Mass Cure Critical Wounds', shortPrefix: 'M.Cure', diceCount: 4, capMult: 40, effectType: 'heal', icon: '💚', actionType: 'standard', castingTime: 'Standard Action' }
    ],
    inflict: [
      { level: 0, id: 'spl-inflict-minor-wounds', name: 'Inflict Minor Wounds', shortPrefix: 'Inflict', diceCount: 0, capMult: 0, flat: 1, effectType: 'damage', icon: '💀', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 1, id: 'spl-inflict-light-wounds', name: 'Inflict Light Wounds', shortPrefix: 'Inflict', diceCount: 1, capMult: 5, effectType: 'damage', icon: '💀', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 2, id: 'spl-inflict-moderate-wounds', name: 'Inflict Moderate Wounds', shortPrefix: 'Inflict', diceCount: 2, capMult: 10, effectType: 'damage', icon: '💀', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 3, id: 'spl-inflict-serious-wounds', name: 'Inflict Serious Wounds', shortPrefix: 'Inflict', diceCount: 3, capMult: 15, effectType: 'damage', icon: '💀', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 4, id: 'spl-inflict-critical-wounds', name: 'Inflict Critical Wounds', shortPrefix: 'Inflict', diceCount: 4, capMult: 20, effectType: 'damage', icon: '💀', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 5, id: 'spl-mass-inflict-light-wounds', name: 'Mass Inflict Light Wounds', shortPrefix: 'M.Inflict', diceCount: 1, capMult: 25, effectType: 'damage', icon: '💀', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 6, id: 'spl-mass-inflict-moderate-wounds', name: 'Mass Inflict Moderate Wounds', shortPrefix: 'M.Inflict', diceCount: 2, capMult: 30, effectType: 'damage', icon: '💀', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 7, id: 'spl-mass-inflict-serious-wounds', name: 'Mass Inflict Serious Wounds', shortPrefix: 'M.Inflict', diceCount: 3, capMult: 35, effectType: 'damage', icon: '💀', actionType: 'standard', castingTime: 'Standard Action' },
      { level: 8, id: 'spl-mass-inflict-critical-wounds', name: 'Mass Inflict Critical Wounds', shortPrefix: 'M.Inflict', diceCount: 4, capMult: 40, effectType: 'damage', icon: '💀', actionType: 'standard', castingTime: 'Standard Action' }
    ],
    sna: [
      null,
      { level: 1, id: 'spl-summon-natures-ally-i', name: "Summon Nature's Ally I", roman: 'I', effectType: 'summon', icon: '🐺', actionType: 'full', castingTime: '1 Round' },
      { level: 2, id: 'spl-summon-natures-ally-ii', name: "Summon Nature's Ally II", roman: 'II', effectType: 'summon', icon: '🐺', actionType: 'full', castingTime: '1 Round' },
      { level: 3, id: 'spl-summon-natures-ally-iii', name: "Summon Nature's Ally III", roman: 'III', effectType: 'summon', icon: '🐺', actionType: 'full', castingTime: '1 Round' },
      { level: 4, id: 'spl-summon-natures-ally-iv', name: "Summon Nature's Ally IV", roman: 'IV', effectType: 'summon', icon: '🐺', actionType: 'full', castingTime: '1 Round' },
      { level: 5, id: 'spl-summon-natures-ally-v', name: "Summon Nature's Ally V", roman: 'V', effectType: 'summon', icon: '🐺', actionType: 'full', castingTime: '1 Round' },
      { level: 6, id: 'spl-summon-natures-ally-vi', name: "Summon Nature's Ally VI", roman: 'VI', effectType: 'summon', icon: '🐺', actionType: 'full', castingTime: '1 Round' },
      { level: 7, id: 'spl-summon-natures-ally-vii', name: "Summon Nature's Ally VII", roman: 'VII', effectType: 'summon', icon: '🐺', actionType: 'full', castingTime: '1 Round' },
      { level: 8, id: 'spl-summon-natures-ally-viii', name: "Summon Nature's Ally VIII", roman: 'VIII', effectType: 'summon', icon: '🐺', actionType: 'full', castingTime: '1 Round' },
      { level: 9, id: 'spl-summon-natures-ally-ix', name: "Summon Nature's Ally IX", roman: 'IX', effectType: 'summon', icon: '🐺', actionType: 'full', castingTime: '1 Round' }
    ]
  };

  function resolveDivineSpontaneousTarget(conversionType, slotLevel, effectiveCl = 1, opts = {}) {
    const type = String(conversionType || '').toLowerCase().trim();
    const numLvl = Number(slotLevel);
    if (!Number.isFinite(numLvl) || numLvl < 0 || numLvl > 9) return null;
    const slotLvl = Math.floor(numLvl);
    const reqTarget = (opts && opts.targetLevel !== undefined && opts.targetLevel !== null && Number.isFinite(Number(opts.targetLevel)))
      ? Math.min(slotLvl, Math.max(0, Math.floor(Number(opts.targetLevel))))
      : slotLvl;
    const cl = Math.max(1, Math.floor(Number(effectiveCl) || 1));

    if (type === 'sna') {
      if (slotLvl < 1 || reqTarget < 1 || reqTarget > 9) return null;
      const entry = DIVINE_SPONTANEOUS_TABLES.sna[reqTarget];
      if (!entry) return null;
      return {
        conversionType: 'sna',
        id: entry.id,
        name: entry.name,
        targetLevel: entry.level,
        slotLevel: slotLvl,
        formula: null,
        effectType: 'summon',
        shortLabel: `SNA ${entry.roman}`,
        compactLabel: `SNA ${entry.roman}`,
        icon: entry.icon,
        actionType: entry.actionType,
        castingTime: entry.castingTime,
        durationText: `${cl} round${cl === 1 ? '' : 's'}`
      };
    }

    if (type === 'rejuvenation') {
      // PHB II p. 39 (Druid ACF: Spontaneous Rejuvenation): Level 1-9 slot -> Fast Healing = spell level for 3 rounds (30 ft. aura)
      if (slotLvl < 1 || slotLvl > 9) return null;
      return {
        conversionType: 'rejuvenation',
        id: 'acf-spontaneous-rejuvenation',
        name: `Spontaneous Rejuvenation (+${slotLvl} Fast Healing)`,
        targetLevel: slotLvl,
        slotLevel: slotLvl,
        formula: null,
        effectType: 'buff',
        fastHealing: slotLvl,
        durationRounds: 3,
        radiusFt: 30,
        shortLabel: `Rejuv (+${slotLvl} FH)`,
        compactLabel: `FH +${slotLvl}`,
        icon: '🌿',
        actionType: 'standard',
        castingTime: 'Standard Action',
        durationText: '3 rounds (30 ft. aura)'
      };
    }

    if (type === 'domain') {
      // PHB II p. 37 (Cleric ACF: Spontaneous Domain Casting): Level 1-9 slot -> chosen Domain spell of same level or lower
      if (slotLvl < 1 || reqTarget < 1 || reqTarget > 9) return null;
      const domainName = String(opts?.domainName || '').trim();
      const domainSpells = Array.isArray(opts?.domainSpells) ? opts.domainSpells : [];
      const domSpell = domainSpells.find(sp => sp && Number(sp.level) === reqTarget)
        || domainSpells.filter(sp => sp && Number(sp.level) <= reqTarget).sort((a, b) => Number(b.level) - Number(a.level))[0]
        || null;
      if (!domSpell || !domSpell.name) return null;
      const compactSpell = domSpell.name.length > 14 ? `${domSpell.name.slice(0, 13)}…` : domSpell.name;
      const shortSpell = domSpell.name.length > 18 ? `${domSpell.name.slice(0, 17)}…` : domSpell.name;
      return {
        conversionType: 'domain',
        id: domSpell.id || `dom-${domainName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${domSpell.level}`,
        name: domSpell.name,
        domainName,
        targetLevel: Number(domSpell.level) || reqTarget,
        slotLevel: slotLvl,
        formula: null,
        effectType: 'domain_spell',
        shortLabel: shortSpell,
        compactLabel: compactSpell,
        icon: '⚜️',
        actionType: 'standard',
        castingTime: 'Standard Action'
      };
    }

    if (type === 'cure' || type === 'inflict') {
      // PHB p. 32: "of the same spell level or lower" -> 9th-level slot converts to 8th-level Mass Cure/Inflict Critical Wounds
      const targetLvl = Math.min(8, reqTarget);
      const entry = DIVINE_SPONTANEOUS_TABLES[type][targetLvl];
      if (!entry) return null;
      const formula = entry.diceCount === 0
        ? String(entry.flat || 1)
        : `${entry.diceCount}d8+${Math.min(cl, entry.capMult)}`;
      return {
        conversionType: type,
        id: entry.id,
        name: entry.name,
        targetLevel: entry.level,
        slotLevel: slotLvl,
        formula,
        effectType: entry.effectType,
        shortLabel: entry.diceCount === 0
          ? `${entry.shortPrefix} (${formula}${type === 'cure' ? ' HP' : ''})`
          : `${entry.shortPrefix} (${formula})`,
        compactLabel: type === 'inflict' ? `Inf ${formula}` : `Cure ${formula}`,
        icon: entry.icon,
        actionType: entry.actionType,
        castingTime: entry.castingTime
      };
    }

    return null;
  }

  // Canonical V3 Companion / Entity kinds (ADR-058)
  const ENTITY_KINDS = ['animal_companion', 'familiar', 'special_mount', 'fiendish_servant'];

  // Official 3.5e arcane SPELL-casting classes (Complete Arcane p.81: excludes invocation/SLA classes like Warlock)
  const ARCANE_SPELLCASTING_CLASSES = [
    'wizard', 'sorcerer', 'bard', 'assassin', 'beguiler', 'duskblade', 'warmage',
    'dread necromancer', 'wu jen', 'hexblade', 'spellthief', 'sublime chord',
    'savage bard', 'battle sorcerer', 'death master', 'sha\'ir', 'red wizard'
  ];

  // Canonical D&D 3.5e default effective-level formulas for Companion / Entity kinds (ADR-058)
  const DEFAULT_ENTITY_LEVEL_FORMULAS = {
    animal_companion: '@classes.druid.level + (@classes.ranger.level >= 4 ? floor(@classes.ranger.level / 2) : 0)',
    familiar: '@classes.wizard.level + @classes.sorcerer.level',
    special_mount: '@classes.paladin.level',
    fiendish_servant: '@level'
  };

  // Canonical D&D 3.5e per-kind Companion / Entity eligibility rules (Phase P3)
  const DEFAULT_ENTITY_ELIGIBILITY = {
    animal_companion: {
      label: 'Animal Companion',
      prerequisite: 'Requires Druid 1+, Ranger 4+, or an Animal Companion / Wild Cohort grant.',
      formula: '(@classes.druid.level >= 1 || @classes.ranger.level >= 4) ? 1 : 0'
    },
    familiar: {
      label: 'Familiar',
      prerequisite: 'Requires Wizard 1+, Sorcerer 1+, or a Summon / Obtain Familiar grant.',
      formula: '(@classes.wizard.level >= 1 || @classes.sorcerer.level >= 1) ? 1 : 0'
    },
    special_mount: {
      label: 'Special Mount',
      prerequisite: 'Requires Paladin 5+ or a Special Mount grant.',
      formula: '@classes.paladin.level >= 5 ? 1 : 0'
    },
    fiendish_servant: {
      label: 'Fiendish Servant',
      prerequisite: 'Requires Blackguard 5+ or a Fiendish Servant grant.',
      formula: '@classes.blackguard.level >= 5 ? 1 : 0'
    }
  };

  // Official D&D 3.5e Druid Wild Shape progression (PHB p.37, Table 3-8 + ELH p.10: +1/day every 4 levels after 18th)
  function getWildShapeProfile(druidLevel, hasElementalFlag) {
    const lvl = Math.max(0, Math.floor(Number(druidLevel) || 0));
    const dailyUses = lvl >= 22 ? (6 + Math.floor((lvl - 18) / 4))
      : (lvl >= 18 ? 6
        : (lvl >= 14 ? 5
          : (lvl >= 10 ? 4
            : (lvl >= 7 ? 3
              : (lvl >= 6 ? 2
                : (lvl >= 5 ? 1 : 0))))));
    const elementalDailyUses = lvl >= 20 ? 3
      : (lvl >= 18 ? 2
        : (lvl >= 16 ? 1 : 0));
    const allowedTypes = ['Animal'];
    if (lvl >= 12) allowedTypes.push('Plant');
    if (lvl >= 16 || hasElementalFlag) allowedTypes.push('Elemental');
    const allowedSizes = ['Small', 'Medium'];
    if (lvl >= 8) allowedSizes.push('Large');
    if (lvl >= 11) allowedSizes.push('Tiny');
    if (lvl >= 15) allowedSizes.push('Huge');
    const elementalAllowedSizes = lvl >= 20
      ? ['Small', 'Medium', 'Large', 'Huge']
      : (lvl >= 16 ? ['Small', 'Medium', 'Large'] : []);
    return {
      effectiveLevel: lvl,
      maxHd: lvl,
      durationHours: lvl,
      dailyUses,
      elementalDailyUses,
      allowedTypes,
      allowedSizes,
      elementalAllowedSizes
    };
  }

  const CHUNK_BOOK_CODE = {
    'mic_compendium.json': 'MIC',
    'srd_dmg2.json': 'DMG2',
    'srd_maneuvers.json': 'ToB',
    'srd_powers.json': 'XPH',
    'srd_powers_splat.json': 'CPsi',
    'srd_soulmelds_splat.json': 'MoI',
    'srd_vestiges_splat.json': 'ToM',
    'srd_mysteries_splat.json': 'ToM',
    'srd_utterances_splat.json': 'ToM',
    'srd_feats_epic.json': 'ELH'
  };

  const BOOK_SOURCE_PATTERNS = [
    [/custom|homebrew|dm boon|campaign pack/i, 'CUSTOM'],
    [/magic item compendium|^mic\b/i, 'MIC'],
    [/spell compendium|^spc\b/i, 'SpC'],
    [/tome of battle|^tob\b/i, 'ToB'],
    [/complete psionic|^cpsi\b/i, 'CPsi'],
    [/tome of magic|^tom\b/i, 'ToM'],
    [/magic of incarnum|^moi\b/i, 'MoI'],
    [/complete warrior|^cw\b/i, 'CW'],
    [/complete divine|^cd\b/i, 'CD'],
    [/complete arcane|^ca\b/i, 'CA'],
    [/complete adventurer|^cad\b/i, 'CAd'],
    [/complete mage|^cm\b/i, 'CM'],
    [/complete scoundrel|^cs\b/i, 'CS'],
    [/complete champion|^cc\b/i, 'CC'],
    [/player'?s handbook ii|^phb2\b|^phb ii/i, 'PHB2'],
    [/dragon magic|^drm\b/i, 'DrM'],
    [/draconomicon|^drac\b/i, 'Drac'],
    [/frostburn|^fb\b/i, 'FB'],
    [/sandstorm|^sand\b/i, 'Sand'],
    [/stormwrack|^storm\b/i, 'Storm'],
    [/libris mortis|^lm\b/i, 'LM'],
    [/lords of madness|^lom\b/i, 'LoM'],
    [/book of exalted deeds|^boed\b/i, 'BoED'],
    [/book of vile darkness|fiendish codex|^bovd\b/i, 'BoVD'],
    [/expanded psionics|\bxph\b/i, 'XPH'],
    [/unearthed arcana|^ua\b/i, 'UA'],
    [/epic level handbook|^elh\b/i, 'ELH'],
    [/races of stone|^ros\b/i, 'RoS'],
    [/races of destiny|^rod\b/i, 'RoD'],
    [/races of the wild|^rotw\b/i, 'RotW'],
    [/races of the dragon|^rotd\b/i, 'RotD'],
    [/heroes of battle|^hob\b/i, 'HoB'],
    [/heroes of horror|^hoh\b/i, 'HoH'],
    [/dungeonscape|^dscape\b/i, 'Dscape'],
    [/cityscape|^cscape\b/i, 'Cscape'],
    [/rules compendium|^rc\b/i, 'RC'],
    [/planar handbook|manual of the planes|^plh\b/i, 'PlH'],
    [/eberron|sarlona|xen'?drik|sharn/i, 'ECS'],
    [/faer[uû]n|champions of ruin|champions of valor|underdark|waterdeep|forgotten realms/i, 'FRCS'],
    [/oriental adventures|savage species|dragonlance|age of mortals|ravenloft|van richten|miniatures handbook|sword and fist|heroes of light|champions of darkness|player'?s companion/i, 'OA'],
    [/monster manual|\bmm\b/i, 'MM'],
    [/dungeon master'?s guide\s+ii|\bdmg2\b|\bdmg\s+ii/i, 'DMG2'],
    [/dungeon master'?s guide|\bdmg\b/i, 'DMG'],
    [/player'?s handbook|\bphb\b|\bsrd\b|deities and demigods/i, 'PHB']
  ];

  const SKILL_MODEL = {
    hasConsolidationToggle: true,
    classSkillTrainedBonus: 0,
    firstLevelMultiplier: 4,
    hasCrossClassHalfRanks: true,
    maxRankOffset: 3,
    swimDoubleAcp: true,
    corePlaySkills: ['Concentration', 'Tumble', 'Jump', 'Spot'],
    corePlaySkillLabels: { Spot: 'Spot / Listen' },
    dmQuickSkills: {
      consolidated: [
        { key: 'perception', name: 'Perception', stat: 'wis', acp: false, aliases: ['perception', 'spot', 'listen'] },
        { key: 'sense_motive', name: 'Sense Motive', stat: 'wis', acp: false, aliases: ['sense_motive', 'sense motive'] },
        { key: 'search', name: 'Search', stat: 'int', acp: false, aliases: ['search'] },
        { key: 'stealth', name: 'Stealth', stat: 'dex', acp: true, aliases: ['stealth', 'hide', 'move_silently', 'move silently'] }
      ],
      standard: [
        { key: 'spot', name: 'Spot', stat: 'wis', acp: false, aliases: ['spot'] },
        { key: 'listen', name: 'Listen', stat: 'wis', acp: false, aliases: ['listen'] },
        { key: 'sense_motive', name: 'Sense Motive', stat: 'wis', acp: false, aliases: ['sense_motive', 'sense motive'] },
        { key: 'search', name: 'Search', stat: 'int', acp: false, aliases: ['search'] },
        { key: 'hide', name: 'Hide', stat: 'dex', acp: true, aliases: ['hide'] },
        { key: 'move_silently', name: 'Move Silently', stat: 'dex', acp: true, aliases: ['move_silently', 'move silently'] }
      ]
    },
    companionDefaultSkills: [
      { key: 'hide', name: 'Hide', stat: 'dex' },
      { key: 'listen', name: 'Listen', stat: 'wis' },
      { key: 'move_silently', name: 'Move Silently', stat: 'dex' },
      { key: 'spot', name: 'Spot', stat: 'wis' },
      { key: 'survival', name: 'Survival', stat: 'wis' },
      { key: 'jump', name: 'Jump', stat: 'str' },
      { key: 'swim', name: 'Swim', stat: 'str' },
      { key: 'climb', name: 'Climb', stat: 'str' },
      { key: 'balance', name: 'Balance', stat: 'dex' }
    ],
    companionFallbackClassKeys: ['hide', 'listen', 'move_silently', 'spot', 'survival']
  };

  const DnD35Ruleset = {
    id: 'dnd35',
    name: 'D&D 3.5e Official RAW',
    abilities: ABILITIES,
    skills: SKILLS,
    skillModel: SKILL_MODEL,
    bonusTypes: BONUS_TYPES,
    stackingBonusTypes: ['dodge', 'circumstance', 'racial', 'untyped', 'synergy'],
    consolidatedSkillBonusMode: 'single_highest',
    actionEconomy: 'standard_move_swift',
    damageTypes: DAMAGE_TYPES,
    energyTypes: ENERGY_TYPES,
    creatureSizes: CREATURE_SIZES,
    sizeAcAttackModifiers: SIZE_AC_ATTACK_MODS,
    sizeGrappleModifiers: SIZE_GRAPPLE_MODS,
    sizeHideModifiers: SIZE_HIDE_MODS,
    chunkBookCode: CHUNK_BOOK_CODE,
    bookSourcePatterns: BOOK_SOURCE_PATTERNS,
    srdArmors: SRD_ARMORS,
    srdShields: SRD_SHIELDS,
    classProficiencies: CLASS_PROFICIENCIES,
    statSwapTargetGroups: STAT_SWAP_TARGET_GROUPS,
    statSwapSources: STAT_SWAP_SOURCES,
    statSwapOps: STAT_SWAP_OPS,
    statSwapScopes: STAT_SWAP_SCOPES,
    ruleSwitchFlags: RULE_SWITCH_FLAGS,
    ruleSwitchParamsSchema: RULE_SWITCH_PARAMS_SCHEMA,
    defenseFlagRegistry: DEFENSE_FLAG_REGISTRY,
    metamagicTransforms: METAMAGIC_TRANSFORMS,
    metamagicRules: METAMAGIC_RULES,
    resolveMetamagicDamageMode,
    castingKnownSources: CASTING_KNOWN_SOURCES,
    spellbookSources: SPELLBOOK_SOURCES,
    resolveCastingKnownSource,
    divineSpontaneousClassRules: DIVINE_SPONTANEOUS_CLASS_RULES,
    resolveDivineSpontaneousTarget,
    entityKinds: ENTITY_KINDS,
    arcaneSpellcastingClasses: ARCANE_SPELLCASTING_CLASSES,
    defaultEntityLevelFormulas: DEFAULT_ENTITY_LEVEL_FORMULAS,
    defaultEntityEligibility: DEFAULT_ENTITY_ELIGIBILITY,
    getWildShapeProfile,

    calcAbilityMod: _core.calcAbilityMod,
    calcMaxSkillRanks(level, isClassSkill) {
      const maxCls = Math.max(1, Number(level) || 1) + 3;
      return isClassSkill ? maxCls : maxCls / 2;
    },
    calcSkillPointCost(isClassSkill, opts = null) {
      if (opts && opts.ableLearner) return 1;
      return isClassSkill ? 1 : 2;
    },
    calcLevelSkillPoints(baseSkill, intMod, racialSkillBonus = 0, isFirstLevel = false) {
      const perLvl = Math.max(1, (Number(baseSkill) || 2) + (Number(intMod) || 0)) + (Number(racialSkillBonus) || 0);
      return isFirstLevel ? perLvl * 4 : perLvl;
    },
    defaultFeatMode: 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)',
    drawbackRules: { kind: 'flaw', maxCount: 2, grantsBonusFeat: true, extraTraitSlots: 0 },
    skillTrickRules: { enabled: true, pointCost: 2 },
    isGeneralFeatLevel(level) {
      const l = Math.max(1, Math.floor(Number(level) || 1));
      return l === 1 || l % 3 === 0;
    },
    calcDefensiveCastingDc(spellLevel) {
      return 15 + Math.max(0, Number(spellLevel) || 0);
    },
    resolveFlurryProfile(_character, monkLevel) {
      const lvl = Math.max(1, Math.floor(Number(monkLevel) || 1));
      return {
        penalty: lvl >= 9 ? 0 : (lvl >= 5 ? -1 : -2),
        extraAttacks: lvl >= 11 ? 2 : 1,
        stepPenalty: 0,
        babDelta: 0
      };
    },
    calcConcentrationBonus(character, ctx = {}) {
      const skillList = Array.isArray(character && character.skills) ? character.skills : Object.values((character && character.skills) || {});
      const concSkill = skillList.find(s => s && String(s.key || s.name || '').toLowerCase().includes('concentration'));
      const conMod = Number(ctx && ctx.conMod) || 0;
      return (Number(concSkill?.ranks) || 0) + conMod + (Number(concSkill?.misc) || 0) + (Number(character?.buffSkillBonus) || 0);
    },
    resolveDefensiveStanceBonus(character) {
      const rawSkills = character && character.skills;
      const skillList = Array.isArray(rawSkills) ? rawSkills : Object.values(rawSkills || {});
      const tumbleSkill = skillList.find(s => s && s.name && String(s.name).toLowerCase() === 'tumble');
      const ranks = tumbleSkill ? (Number(tumbleSkill.ranks) || 0) : 0;
      const qualified = ranks >= 5;
      return {
        fightingDefensivelyDodge: qualified ? 3 : 2,
        totalDefenseDodge: qualified ? 6 : 4,
        skillName: 'Tumble',
        threshold: 5,
        ranks,
        qualified
      };
    },
    getDeathHpThreshold() {
      return -10;
    },
    durationToRounds: _core.durationToRounds,
    formatRoundsDuration: _core.formatRoundsDuration,
    // Official D&D 3.5e Metamagic duration scaling (Extend Spell ×2, Persistent Spell 24 hr)
    applyMetamagicToDuration(durationRounds, durationText, metamagicList) {
      const list = Array.isArray(metamagicList) ? metamagicList : [];
      if (list.length === 0) return { durationRounds, durationText };
      const keys = list.map((m) => String((typeof m === 'string' ? m : (m && (m.transform || m.featId || m.id || m.name))) || '').toLowerCase());
      const hasPersistent = keys.some((k) => k.includes('persist'));
      const hasExtend = keys.some((k) => k.includes('extend'));
      const rawLower = String(durationText || '').toLowerCase();
      if (/instantaneous|permanent|concentration/.test(rawLower)) {
        return { durationRounds, durationText };
      }
      if (hasPersistent) {
        return { durationRounds: 14400, durationText: '24 hr' };
      }
      if (hasExtend && Number.isFinite(Number(durationRounds)) && Number(durationRounds) > 0) {
        const doubled = Math.floor(Number(durationRounds) * 2);
        return { durationRounds: doubled, durationText: DnD35Ruleset.formatRoundsDuration(doubled) };
      }
      return { durationRounds, durationText };
    },
    // Official D&D 3.5e Spell Matrix backlash heal cap (Spell Compendium p.199)
    getEffectiveHealCap(doc, maxHp) {
      const m = Math.max(1, Number(maxHp) || 1);
      const locked = (doc && doc.spellcasting && doc.spellcasting.matrix && doc.spellcasting.matrix.active)
        ? Math.max(0, Math.floor(Number(doc.spellcasting.matrix.lockedDamage) || 0))
        : 0;
      return Math.max(0, m - locked);
    },
    // Official D&D 3.5e Spell Matrix rules (Spell Compendium p.199-200)
    // Backlash damage (1d6/2d6/3d6) cannot be healed while the matrix persists.
    // All three tiers hold only spells of <= 3rd level that are Quicken-eligible (<= 1 standard action).
    spellMatrixTiers: {
      lesser: {
        id: 'spl-lesser-spell-matrix',
        tier: 'lesser',
        name: 'Lesser Spell Matrix',
        spellLevel: 5,
        maxStored: 1,
        maxStoredSpellLevel: 3,
        backlashDice: '1d6',
        allowSequence: false,
        allowAutoTrigger: false,
        durationFormula: '10 min/level',
        loadWindowRounds: 1
      },
      standard: {
        id: 'spl-spell-matrix',
        tier: 'standard',
        name: 'Spell Matrix',
        spellLevel: 7,
        maxStored: 2,
        maxStoredSpellLevel: 3,
        backlashDice: '2d6',
        allowSequence: true,
        allowAutoTrigger: false,
        durationFormula: '10 min/level',
        loadWindowRounds: 2
      },
      greater: {
        id: 'spl-greater-spell-matrix',
        tier: 'greater',
        name: 'Greater Spell Matrix',
        spellLevel: 9,
        maxStored: 3,
        maxStoredSpellLevel: 3,
        backlashDice: '3d6',
        allowSequence: true,
        allowAutoTrigger: true,
        durationFormula: '10 min/level',
        loadWindowRounds: 3
      }
    },
    isSpellMatrixEligible(spell, effectiveSlotLevel, tierKey = 'lesser') {
      const tier = DnD35Ruleset.spellMatrixTiers[tierKey] || DnD35Ruleset.spellMatrixTiers.lesser;
      const lvl = Number(effectiveSlotLevel);
      if (!Number.isFinite(lvl) || lvl < 0 || lvl > tier.maxStoredSpellLevel) {
        return { eligible: false, reason: `Spell level (${lvl}) exceeds Spell Matrix cap (max ${tier.maxStoredSpellLevel}rd level).` };
      }
      const ct = String(spell?.castingTime || spell?.delivery?.castingTime || spell?.actionType || '1 standard action').toLowerCase().trim();
      const isQuickOrStandard = /\b(standard|swift|immediate|free|move)\b/i.test(ct);
      const isLonger = /\b(round|rounds|full[\s-]*round|min|mins|minute|minutes|hour|hours|hr|day|days)\b/i.test(ct);
      if (isLonger || !isQuickOrStandard) {
        return { eligible: false, reason: `Casting time "${spell?.castingTime || ct}" is not Quicken-eligible (must be <= 1 standard action).` };
      }
      return { eligible: true, reason: null };
    },
    // Official D&D 3.5e Contingency (PHB p.213), Psionic Contingency (XPH), and Craft Contingent Spell (CArc p.77)
    contingencyRules: {
      maxActiveSpellContingency: 1,
      psionicsMagicTransparency: true,
      maxCompanionSpellLevel(cl) {
        return Math.min(6, Math.floor(Math.max(1, Number(cl) || 1) / 3));
      },
      maxCraftedContingentSpells(hd) {
        return Math.max(0, Math.floor(Number(hd) || 0));
      }
    },
    calcIterativeBab: _core.calcIterativeBab,
    calcGrapple(bab, strMod, sizeMod, misc) {
      return (Number(bab) || 0) + (Number(strMod) || 0) + (Number(sizeMod) || 0) + (Number(misc) || 0);
    },
    calcBaseSave: _core.calcBaseSave,
    // Official D&D 3.5e Epic Level Progression (DMG p.206):
    // After character level 20, class BAB/save progressions stop; Epic Attack Bonus is +1 at odd levels (21, 23, ...)
    // and Epic Save Bonus is +1 to all saves at even levels (22, 24, ...), regardless of class taken.
    epic: {
      threshold: 20,
      thresholdBasis: 'characterLevel'
    },
    calcEpicBonuses(totalLevels) {
      const lvl = Math.max(0, Math.floor(Number(totalLevels) || 0));
      if (lvl <= 20) return { epicBab: 0, epicSave: 0 };
      const epicLevels = lvl - 20;
      return {
        epicBab: Math.floor((epicLevels + 1) / 2),
        epicSave: Math.floor(epicLevels / 2)
      };
    },
    // Canonical D&D 3.5e Weapon Size & Damage Die Step Progression (DMG p. 28 Table 2-2 & Table 2-3).
    // Preserves non-mixing d6/d8 vs d10/d8 upward ladders while supporting exact downward steps for Small / Feycraft weapons.
    stepWeaponDamageDice: _core.stepWeaponDamageDice,

    // Official D&D 3.5e Monk Unarmed Strike Damage (PHB Table 3-10, p.41 + DMG p.28 size progression):
    // Returns the canonical base unarmed die for a Monk of `monkLevel` at effective creature `sizeCategory`.
    calcMonkUnarmedDamage(monkLevel, sizeCategory = 'Medium') {
      const lvl = Math.max(1, Math.floor(Number(monkLevel) || 0));
      const tier = lvl >= 20 ? 5 : (lvl >= 16 ? 4 : (lvl >= 12 ? 3 : (lvl >= 8 ? 2 : (lvl >= 4 ? 1 : 0))));
      const sz = String(sizeCategory || 'Medium').trim().toLowerCase();
      const tables = {
        fine:       ['1',   '1d2', '1d3', '1d4', '1d6', '1d8'],
        diminutive: ['1d2', '1d3', '1d4', '1d6', '1d8', '1d10'],
        tiny:       ['1d3', '1d4', '1d6', '1d8', '1d10', '2d6'],
        small:      ['1d4', '1d6', '1d8', '1d10', '2d6', '2d8'],
        medium:     ['1d6', '1d8', '1d10', '2d6', '2d8', '2d10'],
        large:      ['1d8', '2d6', '2d8', '3d6', '3d8', '4d8'],
        huge:       ['2d6', '3d6', '3d8', '4d6', '4d8', '6d8'],
        gargantuan: ['3d6', '4d6', '4d8', '6d6', '6d8', '8d8'],
        colossal:   ['4d6', '6d6', '6d8', '8d6', '8d8', '12d8']
      };
      const row = tables[sz] || tables.medium;
      return row[tier] || '1d6';
    },
    resolveEnergyHealingEffect: _core.resolveEnergyHealingEffect,
    resolveEffectiveSizeScope: _core.resolveEffectiveSizeScope,
    resolveWeaponDamageDieSteps: _core.resolveWeaponDamageDieSteps,
    /**
     * D&D 3.5e RAW tactical limits (PHB p.98 Power Attack, PHB p.92 Combat Expertise).
     * Single source of truth for Store reducers, UI steppers, and Rule Master terminal.
     */
    getTacticalLimits(doc) {
      const bab = Math.max(0, Number(doc && doc.bab) || 0);
      if (!doc || typeof doc !== 'object') {
        return { bab: 0, hasPowerAttack: false, hasCombatExpertise: false, powerAttackMax: 0, combatExpertiseMax: 0 };
      }
      const norm = (s) => String(s || '').replace(/^[^A-Za-z0-9]+(\[.*?\])?\s*/, '').trim().toLowerCase();
      let hasPowerAttack = false;
      let hasCombatExpertise = false;
      const checkFeat = (f) => {
        if (!f) return;
        if (typeof f === 'object') {
          const id = String(f.id || '').toLowerCase();
          if (id === 'feat-power-attack') hasPowerAttack = true;
          if (id === 'feat-combat-expertise') hasCombatExpertise = true;
          const nm = norm(f.name || f.featName || '');
          if (nm === 'power attack') hasPowerAttack = true;
          if (nm === 'combat expertise') hasCombatExpertise = true;
          if (Array.isArray(f.grantedCapabilities)) {
            if (f.grantedCapabilities.includes('powerAttack')) hasPowerAttack = true;
            if (f.grantedCapabilities.includes('combatExpertise')) hasCombatExpertise = true;
          }
        } else {
          const nm = norm(f);
          if (nm === 'power attack') hasPowerAttack = true;
          if (nm === 'combat expertise') hasCombatExpertise = true;
        }
      };
      if (Array.isArray(doc.feats)) doc.feats.forEach(checkFeat);
      if (Array.isArray(doc.levelProgression)) {
        doc.levelProgression.forEach((row) => {
          if (row && Array.isArray(row.feats)) row.feats.forEach(checkFeat);
        });
      }
      return {
        bab,
        hasPowerAttack,
        hasCombatExpertise,
        powerAttackMax: hasPowerAttack ? bab : 0,
        combatExpertiseMax: hasCombatExpertise ? Math.min(5, bab) : 0
      };
    },
    /**
     * Single-source D&D 3.5e RAW tactical combat resolver (Power Attack, Charge, Heedless Charge).
     * Shared by AC derivation and weapon attack/damage derivation so BAB buffs never desync AC and attack rolls.
     */
    resolveTacticalCombat(doc, derived = {}) {
      const bab = Math.max(0, Number(derived.bab ?? (doc && doc.bab) ?? 0) || 0);
      const tac = Object.assign({}, (doc && doc.tactical) || {}, derived.tactical || {});
      // Never read stale doc.ruleFlags (previous derive output); only read freshly derived ruleFlags or legoEval.entries.
      let paToAcFlag = (derived.ruleFlags && derived.ruleFlags.powerAttackPenaltyToAc)
        || (derived.legoEval && derived.legoEval.ruleFlags && derived.legoEval.ruleFlags.powerAttackPenaltyToAc)
        || null;
      if (!paToAcFlag && derived.legoEval && Array.isArray(derived.legoEval.entries)) {
        for (let i = 0; i < derived.legoEval.entries.length; i++) {
          const ent = derived.legoEval.entries[i];
          if (ent && ent.ruleFlags && ent.ruleFlags.powerAttackPenaltyToAc) {
            paToAcFlag = ent.ruleFlags.powerAttackPenaltyToAc;
            break;
          }
        }
      }
      const paRaw = Math.max(0, Number(tac.powerAttack) || 0);
      const paAmount = Math.min(bab, paRaw);
      const charge = Boolean(tac.charge || tac.charging);
      const chargeAcPenalty = charge ? 2 : 0;

      const heedlessChargeAvailable = Boolean(paToAcFlag);
      const minPa = (paToAcFlag && typeof paToAcFlag === 'object' && Number.isFinite(Number(paToAcFlag.minPowerAttack)))
        ? Math.max(1, Number(paToAcFlag.minPowerAttack))
        : 5;
      const reqCond = (paToAcFlag && typeof paToAcFlag === 'object' && paToAcFlag.when !== undefined)
        ? String(paToAcFlag.when).toLowerCase().trim()
        : 'charging';
      // Fail-closed closed enum check: unknown `when` values never auto-activate Heedless Charge.
      const allowedWhen = RULE_SWITCH_PARAMS_SCHEMA.powerAttackPenaltyToAc.when.enum;
      const condMet = allowedWhen.includes(reqCond) ? (reqCond === 'charging' ? charge : false) : false;
      const heedlessChargeEligible = heedlessChargeAvailable && condMet && paAmount >= minPa;
      const heedlessChargeActive = heedlessChargeEligible && Boolean(tac.heedlessCharge);

      return {
        bab,
        paAmount,
        paAttackPenalty: heedlessChargeActive ? 0 : paAmount,
        paAcPenalty: heedlessChargeActive ? paAmount : 0,
        charge,
        chargeAcPenalty,
        heedlessChargeAvailable,
        heedlessChargeMinPa: minPa,
        heedlessChargeEligible,
        heedlessChargeActive
      };
    },

    /**
     * D&D 3.5e RAW Arcane Spell Failure (PHB p. 123, Bard p. 29, Warmage/Beguiler/Duskblade/Hexblade, Battle Caster):
     * Evaluates equipped armor & shield ASF per arcane casting class (`byClassId`) using effective armor category
     * (so Mithral shifts one category lighter) while preserving shield ASF unless the class explicitly exempts shields.
     */
    resolveArcaneSpellFailure(asfSources, casterProfiles, otherAsf = 0) {
      const ARMOR_RANK = { none: 0, light: 1, medium: 2, heavy: 3 };
      const SHIELD_RANK = { none: 0, buckler: 1, light: 2, heavy: 3, tower: 4 };
      const sources = Array.isArray(asfSources) ? asfSources : [];
      const profiles = Array.isArray(casterProfiles) ? casterProfiles : [];
      const other = Math.max(0, Math.floor(Number(otherAsf) || 0));
      const rawArmor = sources.reduce((sum, s) => sum + Math.max(0, Number(s && s.asf) || 0), 0);

      const normalizeArmorRank = (v) => {
        if (v === true) return 3;
        const k = String(v || 'none').toLowerCase().trim();
        if (k === 'all') return 3;
        return ARMOR_RANK[k] !== undefined ? ARMOR_RANK[k] : 0;
      };
      const normalizeShieldRank = (v) => {
        if (v === true) return 4;
        const k = String(v || 'none').toLowerCase().trim();
        if (k === 'all') return 4;
        return SHIELD_RANK[k] !== undefined ? SHIELD_RANK[k] : 0;
      };

      const byClassId = {};
      let primaryResult = null;
      profiles.forEach((p) => {
        if (!p || !p.classId) return;
        const isDivineOnly = String(p.tradition || '').toLowerCase() === 'divine';
        const baseArmorRank = isDivineOnly ? 3 : normalizeArmorRank(p.ignoreAsf);
        const bcSteps = (!isDivineOnly && baseArmorRank > 0) ? Math.max(0, Number(p.battleCasterSteps) || 0) : 0;
        const maxArmorRank = Math.min(3, baseArmorRank + bcSteps);
        const maxShieldRank = isDivineOnly ? 4 : normalizeShieldRank(p.ignoreShieldAsf);

        let classArmorAsf = 0;
        sources.forEach((src) => {
          const val = Math.max(0, Number(src && src.asf) || 0);
          if (val <= 0) return;
          if (src.kind === 'shield') {
            const sRank = SHIELD_RANK[String(src.effectiveCategory || 'heavy').toLowerCase()] || 3;
            if (sRank > maxShieldRank) classArmorAsf += val;
          } else {
            const aRank = ARMOR_RANK[String(src.effectiveCategory || 'light').toLowerCase()] || 1;
            if (aRank > maxArmorRank) classArmorAsf += val;
          }
        });
        const entry = {
          classId: p.classId,
          className: p.className || p.classId,
          tradition: p.tradition || 'arcane',
          armor: classArmorAsf,
          other: isDivineOnly ? 0 : other,
          total: isDivineOnly ? 0 : Math.min(100, classArmorAsf + other)
        };
        byClassId[p.classId] = entry;
        if (!primaryResult && !isDivineOnly) primaryResult = entry;
        if (p.isPrimary && !isDivineOnly) primaryResult = entry;
      });

      const aggArmor = primaryResult ? primaryResult.armor : rawArmor;
      return {
        armor: aggArmor,
        other,
        total: Math.min(100, aggArmor + other),
        rawArmor,
        byClassId,
        sources
      };
    },

    bodySlots: ['Head', 'Face', 'Throat', 'Shoulders', 'Body', 'Torso', 'Arms', 'Hands', 'Waist', 'Feet', 'Ring 1', 'Ring 2'],

    spellcastingRules: {
      unlimitedCantrips: false,
      oppositionSchoolSlotCost: 1,
      prohibitOppositionCast: true,
      channelEnergy: false
    },
    favoredClassRules: {
      enabled: false,
      hpPerLevel: 0,
      skillPerLevel: 0,
      defaultCount: 1
    },
    traitRules: {
      enabled: false,
      maxDefault: 0,
      stackingBonusType: null,
      uniqueCategories: false
    },
    resolveCombatManeuvers: null,
    resolveFormTransformation: null,
    resolveChannelEnergy: null,
    resolveAlchemistChassis: null,
    evaluateFirearmProfile: null,
    resolveArcanistCasting: null,
    resolveCompanionProgression: null,
    resolveEidolonBuilder: null,
    resolveKineticistBurn: null,
    resolveOccultistMentalFocus: null,
    resolveHunterFocus: null,
    resolvePhantomStats: null,
    resolveActivePersona: null,
    getClassBabContribution: null,

    getDefaultBuffSpecs() {
      return [
        { id: 'buf-mage-armor', srdId: 'spl-mage-armor', name: 'Mage Armor', category: 'AC', durationCategory: 'hour', rounds: 50, durationText: '1 hr / CL (5 Hours)', notes: '+4 Armor bonus to AC (does not stack with worn armor; highest applies)', fallbackEffects: [{ type: 'stat', targets: ['ac.armor'], mode: 'flat', value: 4, btype: 'Armor' }] },
        { id: 'buf-shield', srdId: 'spl-shield', name: 'Shield (Spell)', category: 'AC', rounds: 10, durationText: '1 min / CL (5 Min)', notes: '+4 Shield bonus to AC; negates Magic Missile attacks', ruleFlags: { immuneMagicMissile: true }, fallbackEffects: [{ type: 'stat', targets: ['ac.shield'], mode: 'flat', value: 4, btype: 'Shield' }] },
        { id: 'buf-bulls-strength', srdId: 'spl-bulls-strength', name: "Bull's Strength", source: 'Spell / Potion', category: 'Stat', rounds: 10, durationText: '1 min / CL (5 Min)', notes: '+4 Enhancement bonus to STR (does not stack with Belt of Giant Strength)', fallbackEffects: [{ type: 'stat', targets: ['ability.str'], mode: 'flat', value: 4, btype: 'Enhancement' }] },
        { id: 'buf-cats-grace', srdId: 'spl-cats-grace', name: "Cat's Grace", source: 'Spell / Potion', category: 'Stat', rounds: 10, durationText: '1 min / CL (5 Min)', notes: '+4 Enhancement bonus to DEX (does not stack with Gloves of Dexterity)', fallbackEffects: [{ type: 'stat', targets: ['ability.dex'], mode: 'flat', value: 4, btype: 'Enhancement' }] },
        { id: 'buf-bears-endurance', srdId: 'spl-bears-endurance', name: "Bear's Endurance", source: 'Spell / Potion', category: 'Stat', rounds: 10, durationText: '1 min / CL', notes: '+4 Enhancement bonus to CON (+2 HP/level, +2 Fortitude save)', fallbackEffects: [{ type: 'stat', targets: ['ability.con'], mode: 'flat', value: 4, btype: 'Enhancement' }] },
        { id: 'buf-haste', srdId: 'spl-haste', name: 'Haste', category: 'Combat', rounds: 6, durationText: '1 rd / CL (6 Rounds)', notes: '+1 Attack, +1 Dodge AC, +1 Reflex, +30 ft Speed, +1 extra attack on Full Attack', ruleFlags: { hasted: true, extraAttackFullAttack: true }, fallbackEffects: [{ type: 'stat', targets: ['attack.all'], mode: 'flat', value: 1, btype: 'Untyped' }, { type: 'stat', targets: ['ac.dodge', 'save.ref'], mode: 'flat', value: 1, btype: 'Dodge' }, { type: 'stat', targets: ['speed.all'], mode: 'flat', value: 30, btype: 'Enhancement' }] },
        { id: 'buf-bless', srdId: 'spl-bless', name: 'Bless', category: 'Morale', rounds: 10, durationText: '1 min / CL', notes: '+1 Morale bonus on attack rolls and saving throws against fear', fallbackEffects: [{ type: 'stat', targets: ['attack.all'], mode: 'flat', value: 1, btype: 'Morale' }] },
        { id: 'buf-prayer-positive', srdId: 'spl-prayer', name: 'Prayer', category: 'Luck', rounds: 6, durationText: '1 rd / CL', notes: '+1 Luck bonus on attack rolls, weapon damage, saves, and skill checks', fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'damage.weapon', 'save.all', 'skill.all'], mode: 'flat', value: 1, btype: 'Luck' }] },
        { id: 'buf-barkskin', srdId: 'spl-barkskin', name: 'Barkskin', category: 'AC', rounds: 50, durationText: '10 min / CL', notes: '+2 to +5 Enhancement bonus to Natural Armor (+1 per 3 CL above 3rd, max +5 at CL 12)', fallbackEffects: [{ type: 'stat', targets: ['ac.natural'], mode: 'formula', formula: '2 + min(3, max(0, floor((@cl - 3) / 3)))', btype: 'Natural Armor Enhancement' }] },
        { id: 'buf-shield-of-faith', srdId: 'spl-shield-of-faith', name: 'Shield of Faith', category: 'AC', rounds: 10, durationText: '1 min / CL', notes: '+2 to +5 Deflection bonus to AC (+1 per 6 CL, max +5 at CL 18)', fallbackEffects: [{ type: 'stat', targets: ['ac.deflection'], mode: 'formula', formula: '2 + min(3, floor(@cl / 6))', btype: 'Deflection' }] },
        { id: 'buf-divine-favor', srdId: 'spl-divine-favor', name: 'Divine Favor', category: 'Combat', rounds: 10, durationText: '1 min (10 Rounds)', notes: '+1 to +3 Luck bonus on attack and weapon damage rolls (+1 per 3 CL, min +1, max +3)', fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'damage.weapon'], mode: 'formula', formula: 'min(3, max(1, floor(@cl / 3)))', btype: 'Luck' }] },
        ...[[1, 'Bard 1-7'], [2, 'Bard 8-13'], [3, 'Bard 14-19'], [4, 'Bard 20']].map(([n, tier]) => ({
          id: `buf-inspire-courage-${n}`, srdId: `buf-inspire-courage-${n}`, name: `Inspire Courage +${n}`, source: `Bardic Music (${tier})`, category: 'Morale', durationCategory: 'short', rounds: 5, durationText: 'While the bard performs + 5 rounds',
          notes: `+${n} Morale bonus on saves vs. charm and fear, +${n} Competence bonus on attack and weapon damage rolls (cast by an ally bard)`,
          fallbackEffects: [
            { type: 'stat', targets: ['atk.all', 'dmg.weapon'], mode: 'flat', value: n, btype: 'Competence' },
            { type: 'when', flow: 'while', branches: [{ condKind: 'situational', condText: 'vs. Charm and Fear Effects', effects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: n, btype: 'Morale' }] }] }
          ]
        })),
        { id: 'buf-inspire-greatness', srdId: 'buf-inspire-greatness', name: 'Inspire Greatness', source: 'Bardic Music (Bard 9+)', category: 'Morale', durationCategory: 'short', rounds: 5, durationText: 'While the bard performs + 5 rounds', notes: '+2 Competence bonus on attack rolls, +1 Competence bonus on Fortitude saves. The 2 bonus Hit Dice (2d10 temporary hit points) are not applied automatically.', fallbackEffects: [{ type: 'stat', targets: ['atk.all'], mode: 'flat', value: 2, btype: 'Competence' }, { type: 'stat', targets: ['save.fort'], mode: 'flat', value: 1, btype: 'Competence' }] },
        { id: 'buf-inspire-heroics', srdId: 'buf-inspire-heroics', name: 'Inspire Heroics', source: 'Bardic Music (Bard 15+)', category: 'Morale', durationCategory: 'short', rounds: 5, durationText: 'While the bard performs + 5 rounds', notes: '+4 Morale bonus on saving throws and +4 Dodge bonus to AC', fallbackEffects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: 4, btype: 'Morale' }, { type: 'stat', targets: ['ac.dodge'], mode: 'flat', value: 4, btype: 'Dodge' }] },
        { id: 'buf-punishing-stance', srdId: 'tob-stance-punishing-stance', lookupType: 'Stance', name: 'Punishing Stance', source: 'Stance', category: 'Stance', durationCategory: 'permanent', rounds: null, durationText: 'Continuous', dmgDice: '1d6', notes: '+1d6 melee weapon damage, -2 penalty to AC', fallbackEffects: [{ type: 'stat', targets: ['ac.total'], mode: 'flat', value: -2, btype: 'Penalty' }, { type: 'roll', kind: 'Damage', dice: '1d6', bonus: 0, dmgType: 'Physical', source: 'Punishing Stance' }] }
      ];
    },

    getDefaultDebuffSpecs() {
      return [
        { id: 'cnd-energy-drained', srdId: 'cnd-energy-drained', lookupType: 'Condition', name: 'Energy Drain (-4 Lvl)', type: 'Condition', source: 'Spell / Undead', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: null, durationText: 'Permanent (Requires Restoration)', negativeLevels: 4, notes: 'D&D 3.5e RAW: 4 Negative Levels! -4 Attack, -4 Saving Throws, -4 Skill/Ability Checks, -20 Max/Current HP, -4 Effective Caster Level.', ruleFlags: { actionRestriction: 'Energy Drained (-4 Negative Levels): -4 on all attacks, saves, skills, ability checks, -20 Max HP, -4 effective Caster Level.' }, fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'save.all', 'skill.all'], mode: 'flat', value: -4, btype: 'Penalty' }, { type: 'stat', targets: ['hp.max'], mode: 'flat', value: -20, btype: 'Penalty' }] },
        { id: 'cnd-sickened', srdId: 'cnd-sickened', lookupType: 'Condition', name: 'Sickened', type: 'Condition', source: 'Condition', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: 10, durationText: '10 Rounds', notes: 'D&D 3.5e RAW: -2 penalty on all attack rolls, weapon damage rolls, saving throws, skill checks, and ability checks', fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'damage.weapon', 'save.all', 'skill.all'], mode: 'flat', value: -2, btype: 'Penalty' }] },
        { id: 'cnd-shaken', srdId: 'cnd-shaken', lookupType: 'Condition', name: 'Shaken', type: 'Condition', source: 'Condition', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: 10, durationText: '10 Rounds', notes: 'D&D 3.5e RAW: Fear condition. -2 penalty on attack rolls, saving throws, skill checks, and ability checks', fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'save.all', 'skill.all'], mode: 'flat', value: -2, btype: 'Penalty' }] },
        { id: 'cnd-fatigued', srdId: 'cnd-fatigued', lookupType: 'Condition', name: 'Fatigued', type: 'Condition', source: 'Condition', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: null, durationText: '8 Hours Rest', notes: 'D&D 3.5e RAW: Cannot run or charge; -2 penalty to STR and DEX.', ruleFlags: { actionRestriction: 'Cannot run or charge (-2 Str, -2 Dex). 8 hours complete rest removes Fatigue.' }, fallbackEffects: [{ type: 'stat', targets: ['ability.str', 'ability.dex'], mode: 'flat', value: -2, btype: 'Penalty' }] },
        { id: 'cnd-entangled', srdId: 'cnd-entangled', lookupType: 'Condition', name: 'Entangled', type: 'Condition', source: 'Condition', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: 5, durationText: '5 Rounds', notes: 'D&D 3.5e RAW: Move at half speed, cannot run or charge, -2 penalty on attack rolls, -4 penalty to DEX (-2 AC and -2 Reflex)', ruleFlags: { halfSpeed: true, actionRestriction: 'Ensnared: moves at half speed, cannot run or charge, Concentration DC 15 + spell level to cast.' }, fallbackEffects: [{ type: 'stat', targets: ['attack.all'], mode: 'flat', value: -2, btype: 'Penalty' }, { type: 'stat', targets: ['ability.dex'], mode: 'flat', value: -4, btype: 'Penalty' }] },
        { id: 'buf-prayer-negative', srdId: 'buf-prayer-negative', name: 'Prayer (Foe)', type: 'Condition', source: 'Spell', category: 'Debuff', durationCategory: 'short', isDebuff: true, rounds: 6, durationText: '1 rd / CL', notes: 'D&D 3.5e RAW: -1 penalty on attack rolls, weapon damage rolls, saves, and skill checks (enemy of the Prayer caster)', fallbackEffects: [{ type: 'stat', targets: ['atk.all', 'dmg.weapon', 'save.all', 'skill.all'], mode: 'flat', value: -1, btype: 'Penalty' }] },
        { id: 'buf-slow', srdId: 'spl-slow', lookupType: 'Spell', name: 'Slow (Spell)', type: 'Condition', source: 'Spell', category: 'Debuff', durationCategory: 'short', isDebuff: true, rounds: 6, durationText: '1 rd / CL (6 Rounds)', notes: 'D&D 3.5e RAW: Only a single move or standard action per turn, -1 penalty to AC, attack rolls, and Reflex saves, half speed', ruleFlags: { halfSpeed: true, actionRestriction: 'Slowed: Only a single Move or Standard action per turn, moves at half speed.' }, fallbackEffects: [{ type: 'stat', targets: ['ac.total', 'attack.all', 'save.ref'], mode: 'flat', value: -1, btype: 'Penalty' }] }
      ];
    },

    assistant: {
      displayName: 'D&D 3.5e',
      shortTag: '3.5e',
      promptVersion: 'e4.4-v1',
      memoryNamespace: 'dnd35',
      compendiumScope: { rulesetId: 'dnd35' },
      bookAbbrevs: ['PHB', 'DMG', 'MM', 'SRD', 'SC', 'MIC', 'PHB II', 'ToB', 'CArc', 'CDiv', 'CAdv', 'CW', 'XPH', 'MoI', 'ToM'],
      editionGuard: [
        'Advantage / Disadvantage (5e)',
        'Bonus Action / 5e Concentration limit (5e)',
        'Short Rest Hit Dice spending (5e)',
        'CMB / CMD (PF1e)',
        '3-Action Economy / Degrees of Success / Proficiency Ranks (PF2e)'
      ],
      commandCapabilities: [
        'next_round', 'long_rest', 'short_rest', 'roll_init', 'toggle_action',
        'attack', 'full_attack', 'aoo', 'roll_save', 'roll_skill', 'roll_dice',
        'open_level_up', 'open_guide', 'hp', 'cast_spell', 'toggle_buff',
        'add_feat', 'add_item', 'use_ability', 'stat_adjust', 'switch_tab',
        'undo', 'open_crafter', 'add_note', 'remember_pref',
        'comp_hp', 'comp_attack', 'comp_full_attack', 'comp_save', 'comp_switch', 'comp_open'
      ],
      crafterPromptFragment: 'Pure Canonical V3 entry (effects/modes/powers/choices)',

      stackingSummary() {
        const stacking = (DnD35Ruleset.stackingBonusTypes || []).join(', ');
        const nonStacking = (DnD35Ruleset.bonusTypes || [])
          .filter(b => b && !b.stacks && b.id !== 'Penalty')
          .map(b => b.id)
          .slice(0, 14)
          .join(', ');
        return `Same-type bonuses do NOT stack (highest wins). Stacking types: ${stacking}. Common non-stacking types: ${nonStacking}.`;
      },

      actionEconomySummary() {
        return 'Per round: 1 Standard + 1 Move (or 1 Full-Round) + 1 Swift (or 1 Immediate, consuming next Swift) + Free actions.';
      },

      buildTacticalSnapshot(derived, char) {
        if (!derived || !char) return null;
        const stackingSet = new Set((DnD35Ruleset.stackingBonusTypes || []).map(s => String(s).toLowerCase()));
        const entries = Array.isArray(derived.lego?.entries) ? derived.lego.entries : [];

        const SAVE_BONUS_POOL = ['Resistance', 'Morale', 'Luck', 'Insight', 'Sacred', 'Profane', 'Competence', 'Alchemical', 'Circumstance'];
        const AC_BONUS_POOL = ['Armor', 'Shield', 'Natural Armor', 'Deflection', 'Dodge', 'Insight', 'Luck', 'Sacred', 'Profane', 'Morale', 'Circumstance'];

        function collectOccupied(targetPredicate, pool) {
          const occupied = {};
          for (const ent of entries) {
            const mods = Array.isArray(ent?.modifiers) ? ent.modifiers : [];
            for (const m of mods) {
              if (!m || !targetPredicate(String(m.target || '').toLowerCase())) continue;
              const val = Number(m.value);
              if (!Number.isFinite(val) || val === 0) continue;
              const rawType = String(m.type || 'Untyped').trim() || 'Untyped';
              const src = String(m.source || ent.name || 'Active Effect').trim();
              if (!occupied[rawType] || Math.abs(val) > Math.abs(occupied[rawType].v)) {
                occupied[rawType] = { v: val, src };
              }
            }
          }
          const openTypes = pool.filter(t => {
            const lc = t.toLowerCase();
            if (stackingSet.has(lc)) return true;
            return !Object.keys(occupied).some(k => k.toLowerCase() === lc);
          });
          return { occupied, openTypes };
        }

        const saves = {};
        const saveDetail = derived.saves?.detail || {};
        for (const key of ['fort', 'ref', 'will']) {
          const det = saveDetail[key] || {};
          const { occupied, openTypes } = collectOccupied(
            t => t === 'save.all' || t === 'saves.all' || t === `save.${key}` || t === `saves.${key}`,
            SAVE_BONUS_POOL
          );
          saves[key] = {
            total: Number(derived.saves?.[key] ?? det.total ?? 0),
            base: Number(det.base ?? 0),
            ability: Number(det.ability ?? 0),
            occupied,
            openTypes
          };
        }

        const acScan = collectOccupied(
          t => t === 'ac' || t === 'ac.total' || t.startsWith('ac.'),
          AC_BONUS_POOL
        );
        if (derived.ac) {
          const acMap = [
            ['Armor', derived.ac.armor],
            ['Shield', derived.ac.shield],
            ['Natural Armor', derived.ac.natural],
            ['Deflection', derived.ac.deflection],
            ['Dodge', derived.ac.dodge]
          ];
          for (const [label, val] of acMap) {
            if (Number(val) > 0 && !acScan.occupied[label]) {
              const srcList = derived.ac.sources?.[label.toLowerCase().split(' ')[0]];
              const src = Array.isArray(srcList) && srcList.length
                ? String(srcList[0].source || srcList[0].name || label)
                : label;
              acScan.occupied[label] = { v: Number(val), src };
            }
          }
          acScan.openTypes = AC_BONUS_POOL.filter(t => {
            const lc = t.toLowerCase();
            if (stackingSet.has(lc)) return true;
            return !Object.keys(acScan.occupied).some(k => k.toLowerCase() === lc);
          });
        }

        const SLOT_ALIAS_MAP = {
          head: 'Head', headband: 'Head', helm: 'Head',
          face: 'Face', eyes: 'Face', goggles: 'Face', mask: 'Face',
          throat: 'Throat', neck: 'Throat', amulet: 'Throat', periapt: 'Throat',
          shoulders: 'Shoulders', cloak: 'Shoulders', mantle: 'Shoulders', cape: 'Shoulders',
          body: 'Body', armor: 'Body', robe: 'Body',
          torso: 'Torso', vest: 'Torso', shirt: 'Torso', tunic: 'Torso',
          arms: 'Arms', wrists: 'Arms', bracers: 'Arms',
          hands: 'Hands', gloves: 'Hands', gauntlets: 'Hands',
          waist: 'Waist', belt: 'Waist',
          feet: 'Feet', boots: 'Feet', shoes: 'Feet',
          ring1: 'Ring 1', 'ring 1': 'Ring 1', ring_1: 'Ring 1',
          ring2: 'Ring 2', 'ring 2': 'Ring 2', ring_2: 'Ring 2'
        };
        const usedSlots = new Set();
        let ringsUsed = 0;
        const markSlot = (rawSlot) => {
          const lc = String(rawSlot || '').trim().toLowerCase();
          if (!lc) return;
          if (SLOT_ALIAS_MAP[lc]) {
            usedSlots.add(SLOT_ALIAS_MAP[lc]);
          } else if (/^ring/.test(lc)) {
            ringsUsed += 1;
            usedSlots.add(ringsUsed === 1 ? 'Ring 1' : 'Ring 2');
          } else {
            const match = (DnD35Ruleset.bodySlots || []).find(s => s.toLowerCase() === lc);
            if (match) usedSlots.add(match);
          }
        };

        // 1. Canonical sheet bodySlots object ({ head: { name, active }, shoulders: ..., ring1: ... })
        if (char.bodySlots && typeof char.bodySlots === 'object') {
          for (const [slotKey, slotVal] of Object.entries(char.bodySlots)) {
            if (!slotVal || typeof slotVal !== 'object') continue;
            const nm = String(slotVal.name || '').trim();
            if (!nm || nm.toLowerCase() === 'none' || slotVal.active === false) continue;
            markSlot(slotVal.bodySlot || slotVal.slot || slotKey);
          }
        }
        // 2. Fallback for legacy/external inventory[] shape
        const inv = Array.isArray(char.inventory) ? char.inventory : [];
        for (const it of inv) {
          if (!it || !it.equipped) continue;
          markSlot(it.bodySlot || it.slot || '');
        }
        const openBodySlots = (DnD35Ruleset.bodySlots || []).filter(s => !usedSlots.has(s));

        const abilities = {};
        if (derived.abilities && typeof derived.abilities === 'object') {
          const mods = derived.abilities.mods || {};
          for (const ab of ['str', 'dex', 'con', 'int', 'wis', 'cha']) {
            const rawVal = derived.abilities[ab];
            if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
              const mod = Number.isFinite(Number(mods[ab])) ? Number(mods[ab]) : DnD35Ruleset.calcAbilityMod(rawVal);
              abilities[ab] = { score: rawVal, mod };
            } else if (rawVal && typeof rawVal === 'object') {
              const sc = Number(rawVal.total ?? rawVal.score ?? 10);
              abilities[ab] = { score: sc, mod: Number(rawVal.mod ?? DnD35Ruleset.calcAbilityMod(sc)) };
            }
          }
        }

        const preparedSpells = [];
        const prepRaw = [
          ...(Array.isArray(char.spellcasting?.preparedSpells) ? char.spellcasting.preparedSpells : []),
          ...(Array.isArray(char.spellcasting?.divineSpells) ? char.spellcasting.divineSpells : []),
          ...(Array.isArray(char.preparedSpells) ? char.preparedSpells : [])
        ];
        for (const sp of prepRaw) {
          if (!sp || !sp.name) continue;
          const totalCount = Number(sp.preparedCount ?? sp.count ?? 1);
          const usedCount = Number(sp.usedCount ?? sp.castCount ?? 0);
          if (sp.cast === true || sp.used === true || (totalCount > 0 && usedCount >= totalCount)) continue;
          if (!preparedSpells.includes(sp.name)) preparedSpells.push(sp.name);
          if (preparedSpells.length >= 24) break;
        }

        const knownSpells = [];
        const knownRaw = [
          ...(Array.isArray(char.spellcasting?.knownSpells) ? char.spellcasting.knownSpells : []),
          ...(Array.isArray(char.knownSpells) ? char.knownSpells : [])
        ];
        for (const sp of knownRaw) {
          const nm = typeof sp === 'string' ? sp : sp?.name;
          if (nm && !knownSpells.includes(nm)) knownSpells.push(nm);
          if (knownSpells.length >= 24) break;
        }

        const consumables = [];
        const addConsumable = (it) => {
          if (!it || !it.name || consumables.length >= 16) return;
          const qty = Number(it.charges ?? it.qty ?? it.quantity ?? 1);
          if (qty <= 0) return;
          const label = qty > 1 ? `${it.name} (${qty})` : it.name;
          if (!consumables.includes(label)) consumables.push(label);
        };
        if (Array.isArray(char.consumables)) {
          char.consumables.forEach(addConsumable);
        }
        for (const it of [...(Array.isArray(char.gearPool) ? char.gearPool : []), ...inv]) {
          if (!it || !it.name || consumables.length >= 16) continue;
          const cat = String(it.category || it.type || it.item?.subtype || '').toLowerCase();
          const isCons = it.consumable || it.item?.consumable || /potion|oil|scroll|wand|staff|elixir|consumable/.test(cat) || (Number(it.charges) > 0);
          if (isCons) addConsumable(it);
        }
        const activeBuffs = (Array.isArray(char.buffs) ? char.buffs : [])
          .filter(b => b && b.active !== false && b.name)
          .slice(0, 16)
          .map(b => b.roundsLeft != null ? `${b.name} (${b.roundsLeft}r)` : b.name);
        const feats = (Array.isArray(char.feats) ? char.feats : [])
          .map(f => typeof f === 'string' ? f : f?.name)
          .filter(Boolean)
          .slice(0, 24);

        return {
          ruleset: 'dnd35',
          abilities,
          saves,
          ac: {
            total: Number(derived.ac?.total ?? 10),
            touch: Number(derived.ac?.touch ?? 10),
            flatFooted: Number(derived.ac?.flatFooted ?? derived.ac?.flat ?? 10),
            occupied: acScan.occupied,
            openTypes: acScan.openTypes
          },
          openBodySlots,
          activeBuffs,
          candidates: {
            preparedSpells,
            knownSpells,
            consumables,
            feats
          }
        };
      }
    },

    getUsageModesResetOn: _core.getUsageModesResetOn,

    // D&D 3.5e DMG p.291 / ELH: +1..+5 overcomes DR/magic; +6+ also overcomes DR/epic.
    resolveDrEnhancementBypass(enhancementBonus) {
      const e = Math.floor(Number(enhancementBonus) || 0);
      if (e < 1) return [];
      return e >= 6 ? ['Magic', 'Epic'] : ['Magic'];
    },

    // D&D 3.5e does not use PF1e Grit / Panache pools.
    resolveGritPanache(_character, _ctx = {}) {
      return null;
    },

    // D&D 3.5e PHB p.145: 10% flat chance on d% to stabilize when dying.
    resolveStabilizeCheck(_ctx = {}) {
      return {
        kind: 'percent',
        die: '1d100',
        targetMax: 10,
        dc: null,
        modifier: 0,
        negHpPenalty: 0,
        label: 'Stabilize (10%)',
        formula: '1d100',
        successText: 'Roll 1–10 on d% to stabilize (otherwise −1 HP)'
      };
    },

    /**
     * Pure D&D 3.5e RAW Hit Points condition evaluator (PHB p. 145).
     * Healthy (>0), Staggered (nonlethal == current), Unconscious (nonlethal > current),
     * Disabled (0), Dying (-1 to -9), Dead (<= -10).
     */
    evaluateHpCondition(hpObj, _opts = {}) {
      const hp = hpObj && typeof hpObj === 'object' ? hpObj : {};
      const cur = Number(hp.current ?? hp.max ?? 1);
      const nl = Math.max(0, Number(hp.nonlethal) || 0);
      if (cur <= -10) return { status: 'dead', label: 'Dead', severity: 'fatal', badge: '💀 Dead' };
      if (cur <= -1) return { status: 'dying', label: 'Dying', severity: 'critical', badge: '🩸 Dying' };
      if (cur === 0) return { status: 'disabled', label: 'Disabled', severity: 'warn', badge: '⚠️ Disabled' };
      if (nl > cur) return { status: 'unconscious', label: 'Unconscious', severity: 'warn', badge: '💤 Unconscious' };
      if (nl > 0 && nl === cur) return { status: 'staggered', label: 'Staggered', severity: 'warn', badge: '💫 Staggered' };
      return { status: 'healthy', label: 'Healthy', severity: 'ok', badge: '' };
    },

    ruleMaster: {
      edition: 'D&D 3.5e',
      official: 'Official 3.5e',
      officialLow: 'official 3.5e',
      rulesetJsonFragment: '',
      includeRulesetField: false,
      appTitle: 'Joyful-Fermi D&D 3.5e',
      sourceHint: '3.5e sourcebook citation',
      defaultSource: 'Core 3.5e',
      classSourceHint: 'Unearthed Arcana p.58',
      classSkillsExample: '"concentration", "knowledge_the_planes"',
      monsterCombatField: '"grapple": 6,',
      monsterCombatNote: 'grapple',
      rawLine: 'STRICT D&D 3.5e RAW ONLY (NEVER 5e Advantage/Proficiency/Concentration, Pathfinder, or 4e). Output canonical English Title Case. NEVER emit U+1F3B2 die emoji.',
      rawGuardrail: `D&D 3.5E RAW + SPLATBOOK / VARIANT / ACF / HOMEBREW ENGINE RULES:
1. BROAD D&D 3.5E SOURCES (CORE + SPLATBOOKS + UNEARTHED ARCANA + DRAGON MAGAZINE):
   - Because standard core rules are already in the local compendium, queries sent to Rule Master often target extended D&D 3.5e sources, variants, or Homebrew:
     a) Official System Reference Document (SRD v3.5) & Unearthed Arcana (Class Variants like Adventurer/Martial Rogue, Cloistered Cleric, Thug Fighter, Domain Wizard, Urban Ranger, Whirling Frenzy, Flaws, Traits, Bloodlines)
     b) Official D&D 3.5e Rulebooks & Splatbooks (Player's Handbook I & II, DMG I & II, Monster Manual I-V, Complete Warrior/Arcane/Divine/Adventurer/Mage/Scoundrel/Champion, Spell Compendium, Magic Item Compendium, Tome of Battle, Tome of Magic, Frostburn, Sandstorm, Stormwrack, Libris Mortis, Lords of Madness, Heroes of Horror/Battle, Book of Exalted Deeds, Book of Vile Darkness, Expanded Psionics Handbook, Complete Psionic, Magic of Incarnum, Races of Stone/Destiny/the Wild/the Dragon, Dungeonscape, Cityscape, Planar Handbook, Dragon Magic, Draconomicon, Fiendish Codex I & II, Champions of Valor/Ruin, Forgotten Realms / Eberron 3.5e books)
     c) Official Alternate Class Features (ACFs), Racial Substitution Levels, Tactical/Reserve/Regional/Heritage Feats, and Dragon Magazine Compendium / Dragon Magazine 3.5e issues.
2. HOMEBREW, SKILL/STAT GRANTS & CAMPAIGN CUSTOMIZATIONS:
   - If the query asks for a Homebrew, Skill Bonus, Ability/Save/Attack/AC Grant, or Campaign Feature (e.g., "boon, skill: +ride", "Homebrew: +4 Ride", "+2 Initiative", "Boon: CL +1"), DO NOT reject it and NEVER force-map it to an unrelated PHB feat (such as mapping a Ride skill boon to "Mounted Combat").
   - Instead, synthesize a clean Pure Canonical V3 (schemaVersion: 3) entry with exact "effects" blocks (e.g. [{"type": "stat", "targets": ["skill.ride"], "mode": "flat", "value": 4, "btype": "Untyped"}]) and source "Homebrew / Campaign Grant".
3. ZERO 5E / 4E / PATHFINDER MECHANICS:
   - Absolutely NO 5e mechanics (No Advantage/Disadvantage, No Bonus Action, No Finesse adding Dex to damage, No -5/+10 GWM, No Short Rest, No Concentration slots).
   - Absolutely NO Pathfinder / PF1e / Starfinder rules or DandWiki forum inventions unless explicitly requested as a Homebrew/Custom rule.
4. OFFICIAL 3.5E ENGLISH, NAME STANDARDIZATION & NO DICE EMOJI (U+1F3B2):
   - Output 100% official D&D 3.5e RAW English terminology in all fields.
   - STANDARDIZE ALL NAMES ("name" field): Always convert messy user input into clean, canonical D&D 3.5e Title Case:
     * Homebrew / Grants -> "Homebrew: Ride (+4)", "Homebrew: Initiative (+2)"
     * Targetable Feats -> "Weapon Focus", "Skill Focus" (use choices[] for player selection)
     * Class Variants -> "Rogue (Adventurer Variant)", "Cleric (Cloistered Cleric)"
   - NEVER output placeholder names like "Non-Existent Class" or "Unknown".
   - NEVER include the 6-sided die emoji (U+1F3B2) anywhere in any string.`,
      v3MechanicsContract: `PURE CANONICAL V3 MECHANICS CONTRACT (schemaVersion: 3 — STRICT):
- BANNED V2 KEYS: NEVER emit "modifiers", "damageParts", "defenses", or "resources" anywhere! All mechanics live ONLY in "effects", "choices", "powers", and "modes".
- "effects" block types:
  1. Stat bonus/penalty: {"type": "stat", "targets": ["ac.deflection"|"ac.natural"|"ac.dodge"|"ac.armor"|"ac.shield"|"ac.sacred"|"ac.insight"|"ac.total"|"atk.all"|"atk.melee"|"atk.ranged"|"atk.weapon"|"dmg.all"|"dmg.melee"|"dmg.ranged"|"save.fort"|"save.ref"|"save.will"|"save.all"|"str"|"dex"|"con"|"int"|"wis"|"cha"|"initiative"|"grapple"|"cmd.stability"|"speed.land"|"speed.fly"|"casterLevel"|"caster.spellPenetration"|"spell.dc"|"spell.asf"|"weapon.damageDieStep"|"weapon.extraBaseDice"|"hp.max"|"skill.spot"|"skill.move-silently"|"skill.use-magic-device"|...], "mode": "flat", "value": 2, "btype": "Untyped"|"Enhancement"|"Deflection"|"Natural Armor"|"Dodge"|"Resistance"|"Morale"|"Luck"|"Insight"|"Sacred"|"Profane"|"Competence"|"Circumstance"|"Alchemical"|"Racial"|"Size"|"Armor"|"Shield"|"Inherent"|"Penalty", "recipient": "self"|"allies"|"target"|"area"} (omit "recipient" or set "self" for bearer/caster buffs; set "allies" for party auras or "target"|"area" for enemy debuffs so party/enemy effects never pollute self totals).
     * CLamped per-CL scaling: {"type": "stat", "targets": ["atk.all", "dmg.all"], "mode": "perCL", "value": 1, "per": 3, "min": 1, "max": 3, "btype": "Luck"} (ONLY include "max" when the rule text explicitly states a maximum cap; omit "max" completely when uncapped — never invent 5, 10, or 20).
     * Base + capped formula (Shield of Faith style): {"type": "stat", "targets": ["ac.deflection"], "mode": "formula", "formula": "2 + min(3, floor(@cl / 6))", "btype": "Deflection"}
     * Threshold tiers by level: {"type": "when", "flow": "if", "branches": [{"condKind": "state", "condText": "@level >= 7", "effects": [{"type": "stat", "targets": ["ac.natural"], "mode": "flat", "value": 2, "btype": "Natural Armor"}]}, {"condKind": "else", "condText": "", "effects": [{"type": "stat", "targets": ["ac.natural"], "mode": "flat", "value": 1, "btype": "Natural Armor"}]}]}
     * Ability / Stat Swap (A -> B): {"type": "stat", "mode": "replaceStat", "swapTarget": "atk.ranged.abilityMod"|"atk.melee.abilityMod"|"atk.thrown.abilityMod"|"dmg.melee.abilityMod"|"save.will.abilityMod"|"save.ref.abilityMod"|"save.fort.abilityMod"|"ac.abilityMod"|"initiative.abilityMod"|"hp.abilityMod"|"grapple.abilityMod"|"skill.<slug>.abilityMod", "targets": ["<same as swapTarget>"], "subOp": "max"|"replace"|"add", "fromStat": "str"|"dex"|"con"|"int"|"wis"|"cha", "toStat": "str"|"dex"|"con"|"int"|"wis"|"cha"|"@level"|"@classLevel"|"@cl", "swapScope": "all"|"finessable"|"one_handed_or_light"|"simple_or_natural"|"thrown"|"bow_or_crossbow"|"chosen_weapon"|"discipline_weapons"|"light_or_no_armor"|"not_flat_footed"|"mind_affecting", "btype": "Untyped"}
  2. Dice / Damage / Healing / Fast Healing: {"type": "roll", "kind": "Damage"|"Healing"|"Temp HP"|"Fast Healing", "count": 2, "die": "d6"|"flat", "flat": 0, "dmgType": "Fire"|"Cold"|"Acid"|"Electricity"|"Sonic"|"Force"|"Energy"|"Holy"|"Unholy"|"Precision"|"Slashing"|"Piercing"|"Bludgeoning"|"Untyped", "scaling": "flat"|"perCL", "per": 1, "max": 10, "crit": "multiply"|"onCritOnly", "combatScope": "melee"|"ranged"|"both"} (for ANY fixed flat Damage, Healing, Temp HP, or Fast Healing without dice, set "die": "flat", put the fixed number in "count", and set "flat": 0 — e.g. {"type":"roll","kind":"Damage","count":12,"die":"flat","flat":0,"dmgType":"Acid","scaling":"flat"}; use "crit": "multiply" for flat weapon damage bonuses that multiply on critical hits in 3.5e RAW such as Collision +5 or Sharpened +1, "crit": "onCritOnly" for crit-only burst dice, and omit "crit" for non-multiplying bonus energy damage like +1d6 Fire or +12 Acid; for weapon attack damage riders such as "Melee weapons deal +2d8 damage to living targets", set "combatScope": "melee" and "condition": "vs. Living").
  3. Defenses & Senses: {"type": "defense", "mode": "DR"|"Spell Resistance"|"Energy Resistance"|"Immunity"|"Condition Immunity"|"Sense / Movement"|"Concealment %"|"Fortification %", "what": "cold iron"|"Fire"|"Sleep"|"Darkvision 60 ft.", "value": 10} (for additive SR bonuses like "+2 to existing SR", add "op": "add"; "Fortification %" is STRICTLY for Critical Hit / Sneak Attack negation with value:25|50|75 — NEVER use it for AoE/spell/elemental percentage damage reduction; "Concealment %" is STRICTLY for concealment/miss chance — NEVER use it for Cover; emit AoE % reduction, Cover, and other special rules as {"type":"effect","effectKind":"rule","label":"...","text":"..."}).
  4. Pool / Daily Resource: {"type": "resource", "name": "Ability Uses", "varKey": "ability_uses", "resMode": "spend", "scaling": "flat", "max": 3, "reset": "perDay"|"perEncounter"|"cooldown"}
     * Cast-time spell-slot sacrifice dial (spell top-level effects[] ONLY): {"type": "resource", "name": "Sacrifice Spell Slot", "varKey": "sacrificed_slot", "resMode": "dial", "maxMode": "spellLvl", "dialCost": "spellSlot", "reset": "atWill"} — reference @sacrificed_slot in formulas (e.g. "4d6 + 2 * @sacrificed_slot" or roll scaling:"perVar" with varKey:"sacrificed_slot", varMode:"flat", amount:2).
  5. Metamagic / Spell Carrier: {"type": "carrier", "carrierMode": "metamagic", "slotAdj": 2, "costMode": "slot"|"sudden"|"passive", "transform": "empower"|"maximize"|"extend"|"quicken"|"enlarge"|"widen"|"custom"}
  6. Rule Switch / Narrative Rule: {"type": "effect", "effectKind": "ruleSwitch", "flag": "noAutoFailFortSaveOnNat1"|"shieldToTouchAc"|"monkeyGrip"|"naturalSpell"|"uncannyDodge"|"ignoreArmorSpeedPenalty"|"oneHandedOffHandAsLight"} OR {"type": "effect", "effectKind": "rule", "label": "Short Chip Title", "text": "Full D&D 3.5e RAW rule text", "surface": "auto"|"defense"|"rules"|"hidden"} (optional surface overrides Play HUD placement: default "auto", "defense" for Defense & Saves chip strip, "rules" for Active Rules & Auras only, "hidden" to omit from Play).
     * MANDATORY RULE CAPTURE: Every mechanical benefit or penalty clause that cannot be losslessly represented by a numeric stat/defense/roll/resource/ruleSwitch block MUST be emitted as effectKind:"rule" — never silently drop it.
     * TITLE PRESERVATION: Preserve exact user-supplied titles (e.g. "Boon of Elusiveness Lesser") verbatim; never strip "Boon " or rename to "Homebrew: Of ...".
  7. Conditional "when" (CLOSED VOCABULARY!): {"type": "when", "flow": "while", "branches": [{"condKind": "state"|"situational"|"wieldingChosenWeapon"|"wieldingChosenShield"|"castingChosenSchool"|"notFlatFooted", "condText": "...", "effects": [...]}]}
     * CRITICAL: Use condKind "state" ONLY when condText is in the closed vocabulary ("raging", "charging", "flanking", "fightingDefensively", "totalDefense", "powerAttack", "combatExpertise", "higherGround", "pointBlankShot", "toggle:<key>", "stance:<name>", "@level >= N", "alignment:evil", "alignment:good", "alignment:lawful", "alignment:chaotic", "unarmored & noShield"). For ANY other condition ("vs. poison", "against giants", "in shadowy illumination"), you MUST set "condKind": "situational"!
     * SCOPING: Only place effects explicitly governed by a conditional clause ("While raging...", "When flanking...") inside when.branches[].effects; separate unconditional sentences ("You also gain DR 5/magic.") MUST be top-level sibling objects in effects[] OUTSIDE any when block.
  8. Natural Attack: {"type": "attack", "attackMode": "natural", "weaponName": "Claw", "count": 2, "dice": "1d6", "dmgType": "Slashing", "natKind": "primary"}
- "choices": [{"id": "ch-weapon", "key": "weapon"|"skill"|"ability"|"energy"|"school"|"custom", "label": "Chosen Weapon", "count": 1}]
- "powers": [{"id": "pw-slug", "kind": "inline"|"attached", "name": "Breath Weapon (Su)", "action": "Standard"|"Move"|"Swift"|"Immediate"|"Free"|"Full-Round", "usage": {"mode": "perDay"|"perEncounter"|"atwill"|"cooldown"|"resourcePool", "uses": 3, "recharge": "1d4"}, "area": "30-ft. Cone", "dcFormula": "10 + 1/2 HD + Con", "save": {"type": "Reflex", "effect": "Half"}, "effects": [...]}]
  * ACTIVATED POWERS vs. PASSIVE EFFECTS: Use top-level powers[] ONLY for abilities that require explicit activation (command word, Standard/Move/Swift/Immediate/Full-Round action cost, limited charges/uses per day, or standalone AoE/save-DC active powers — NOT as a standalone "resource" block inside effects[]). Continuous/passive item or feat bonuses and passive weapon damage riders (e.g. "Melee weapons deal +2d8 damage to living targets") MUST live in top-level effects[] (using "combatScope": "melee"|"ranged"|"both" on roll blocks) — NEVER wrap continuous passive effects inside powers[] with a fabricated Standard action.
  * TIMED RETALIATION / RECURRING SPELLS (e.g. Fire Shield, Justice of the Wyrm King, Call Lightning): Do NOT put repeatable retaliation/triggered damage in top-level spell effects[]; emit an inline power in powers[] (action: "Free"|"Standard", usage: {"mode": "atwill"|"perDay"}, effects: [roll]) and fill delivery.target ("You"), delivery.attack ("none"), and delivery.spellResistance ("Yes"|"No"). Cast-time extra-slot dials live in top-level spell effects[], NEVER inside powers[].
- "modes": [{"id": "mode-off", "name": "Inactive", "label": "Inactive", "effects": []}, {"id": "mode-slug", "name": "Mode Label", "label": "Mode Label", "effects": [...]}] (for mutually exclusive selectable combat sheet modes).`,
      bonusTypesList: '"Untyped"|"Enhancement"|"Deflection"|"Natural Armor"|"Dodge"|"Resistance"|"Morale"|"Luck"|"Insight"|"Sacred"|"Profane"|"Competence"|"Circumstance"|"Racial"|"Size"',
      effectKindsList: '"ruleSwitch"|"rule"',
      consumableSources: { wand: 'DMG p.245', potion: 'DMG p.229', scroll: 'DMG p.238', defaultSrd: 'SRD 3.5e' },
      freeTextTypeUnion: 'Feat|Special Ability|Racial Trait|Class Feature|Class|Monster|Homebrew|Weapon|Armor|Shield|Ring|Wondrous Item|Augment Crystal|Item Modifier|Spell|Power|Potion|Scroll|Wand|Consumable|Maneuver|Stance|Template|Race|Deity|Domain|Condition',
      raceLevelAdjField: '\n      "levelAdjustment": 0,',
      raceInnerLevelAdjField: ',\n        "levelAdjustment": 0',
      monsterLevelAdjField: '\n        "levelAdjustment": null,',
      chassisGuides: {
        spell: 'CHASSIS (Spell/Power/Maneuver): Include "spell":{"system":"spell"|"maneuver"|"psionic"|"soulmeld"|"mystery"|"utterance"|"vestige","school","components":[],"classLevels":[{"class":"...","level":1}]}, "delivery":{"action","range","target","attack","save":{"type","effect"},"spellResistance"}, "lifecycle":{"usage":{"mode":"spellSlot","slotLevel":1},"duration","durationText"}. Guard CL scaling with max(0,@cl - N). Timed retaliation/recurring spells (Fire Shield, Call Lightning) put repeatable damage in powers[] (kind:"inline", action:"Free"|"Standard", usage:{"mode":"atwill"}) rather than top-level effects[]; cast-time extra-slot sacrifice uses top-level effects[] {"type":"resource","name":"Sacrifice Spell Slot","varKey":"sacrificed_slot","resMode":"dial","maxMode":"spellLvl","dialCost":"spellSlot","reset":"atWill"} referenced via @sacrificed_slot.',
        race: 'CHASSIS (Race/Template): Include non-empty "text" summary, "size","baseSpeed", and "race":{"kind":"race"|"template","size","speed","favoredClass","levelAdjustment"} plus racial ability/skill/AC stat effects.',
        class: 'CHASSIS (Class): Include "progression":{"mode":"base"|"prestige","maxLevel":10,"hitDie":8,"bab":"good"|"average"|"poor","saves":{"fort","ref","will"},"skillPointsPerLevel":2,"classSkills":[],"levels":[{"level":1,"features":[{"name":"...","featureType":"Ex"|"Su"|"Sp","effects":[]}]}]}. Keep top-level effects:[] unless unconditional passive.',
        monster: 'CHASSIS (Monster): Include "monster":{"size","creatureType","subtypes":[],"cr","hitDice","hdCount","hdDie","hdBonus","hp","init","speeds":{},"ac":{},"bab","grapple","saves":{"fort","ref","will"},"abilities":{"str","dex","con","int","wis","cha"},"attacks":[],"specialAbilities":[]}.',
        feat: 'CHASSIS (Feat/Ability): Include "prereq","isFighterBonusFeat","text","effects[]". Put triggered/daily abilities in "powers[]" and toggleable sheet modes in "modes[]".',
        weapon: 'CHASSIS (Weapon): Include composite recipe fields "baseItemId","material","enhancementBonus","enhancements":[] when built from an SRD base weapon (put ONLY non-catalog/homebrew/MIC extras in "effects[]"/"powers[]", never duplicate weapon enhancement bonus in "effects[]"), plus "priceGp","weightLb","weapon":{"category","handedness","damageDice","critMin","critMult","dmgType","rangeIncrement"},"item":{"subtype":"Weapon","slot":"Weapon","price","consumable":false}. Use "weapon.damageDieStep" for official D&D 3.5e DMG p.28 size-step progressions (1d8->2d6->3d6); when a custom/homebrew weapon explicitly specifies a non-RAW target base die (e.g. "1d8 becomes 3d8"), set "weapon.damageDice":"3d8" directly instead of "weapon.damageDieStep".',
        armor: 'CHASSIS (Armor/Shield): Include composite recipe fields "baseItemId","material","enhancementBonus","enhancements":[] when built from an SRD base armor/shield (e.g. "arm-chainmail","mat-mithral",enhancementBonus:5,enhancements:["enh-fortification"]; put ONLY non-catalog/homebrew/MIC extras in "effects[]"/"powers[]", never duplicate armor enhancement bonus in "effects[]", and use "Fortification %" instead of partial "Immunity"), plus "priceGp","weightLb","armor":{"category","acBonus","maxDex","acp","asf","speed30","speed20"},"item":{"subtype":"Armor","slot":"Body"|"Shield","price","consumable":false}.'
      },
      monsterSchemaHint: '\nMONSTER REQUIREMENT: Include "monster": {"size", "creatureType", "subtypes", "cr", "hitDice", "hdCount", "hdDie", "hdBonus", "hp", "ac", "bab", "saves", "abilities", "attacks", "specialAbilities"}.',
      bannedCategories: [],
      useDnd35FewShots: true,
      books: {
        deity: 'Deities & Demigods, Faiths and Pantheons, Dragons of Faerûn, Wyrms of the North, Champions of Ruin, Fiendish Codex',
        domain: "Spell Compendium, Player's Handbook, Complete Divine",
        spell: 'd20srd.org, Spell Compendium, PHB, PHB2, XPH, or official WotC 3.5e publications',
        feat: 'PHB I & II, Complete Series, Tome of Battle, Unearthed Arcana (Flaws, Traits, ACFs), Races series, Frostburn, Sandstorm, Stormwrack, Libris Mortis, BoED/BoVD, Dragon Magazine Compendium',
        item: 'SRD 3.5e, Magic Item Compendium, DMG, DMG2, PHB, Frostburn, Sandstorm, Stormwrack, Races series, or splatbooks',
        item_mod: 'DMG, DMG2, Magic Item Compendium, Eberron, Frostburn, Sandstorm, or Stormwrack',
        race: 'Monster Manual, PHB, Races of Stone/Destiny/the Wild/the Dragon, Frostburn, Sandstorm, Stormwrack, Planar Handbook, or Forgotten Realms/Eberron 3.5e books',
        condition: 'official D&D 3.5e SRD or DMG conditions',
        cls: 'PHB I & II, DMG, Complete Series, Tome of Battle, Unearthed Arcana (Variant Character Classes p.47-70), and official 3.5e splatbooks',
        monster: 'Monster Manual I-V, Frostburn, Sandstorm, Stormwrack, Libris Mortis, Lords of Madness, Eberron, or official 3.5e publications'
      },
      sourceCatalog: [
        { code: "PHB", name: "Player's Handbook 3.5", cat: "Core", note: "Core classes, races, feats, skills, and spells", url: "https://www.d20srd.org/index.htm" },
        { code: "DMG", name: "Dungeon Master's Guide 3.5", cat: "Core", note: "Magic items, prestige classes, and treasure", url: "https://www.d20srd.org/index.htm" },
        { code: "DMG2", name: "Dungeon Master's Guide II", cat: "Core Expansion", note: "Expanded magic items, item templates, enhancements, and feats", url: "https://srd.dndtools.org" },
        { code: "MM", name: "Monster Manual 3.5", cat: "Core", note: "Monsters, racial traits, and templates", url: "https://www.d20srd.org/index.htm" },
        { code: "MIC", name: "Magic Item Compendium", cat: "Equipment", note: "Expanded magic items, body slots, and augment crystals", url: "https://srd.dndtools.org" },
        { code: "SpC", name: "Spell Compendium", cat: "Spells", note: "Consolidated master archive of splatbook spells", url: "https://srd.dndtools.org" },
        { code: "ToB", name: "Tome of Battle (Book of 9 Swords)", cat: "Combat", note: "Martial maneuvers, stances, and Martial Adept classes", url: "https://srd.dndtools.org" },
        { code: "CW", name: "Complete Warrior", cat: "Splatbook", note: "Martial classes, tactical & combat feats, prestige classes", url: "https://srd.dndtools.org" },
        { code: "CD", name: "Complete Divine", cat: "Splatbook", note: "Divine classes, domains, and divine feats", url: "https://srd.dndtools.org" },
        { code: "CA", name: "Complete Arcane", cat: "Splatbook", note: "Warlock, Warmage, invocations, and metamagic feats", url: "https://srd.dndtools.org" },
        { code: "CAd", name: "Complete Adventurer", cat: "Splatbook", note: "Scout/Ninja/Spellthief, stealth & mobility feats", url: "https://srd.dndtools.org" },
        { code: "CM", name: "Complete Mage", cat: "Splatbook", note: "Arcane specialist options and Reserve Feats", url: "https://srd.dndtools.org" },
        { code: "CS", name: "Complete Scoundrel", cat: "Splatbook", note: "Tactical tricks, Skill Tricks, Luck Feats", url: "https://srd.dndtools.org" },
        { code: "CC", name: "Complete Champion", cat: "Splatbook", note: "Deity affiliations and Domain Devotion feats", url: "https://srd.dndtools.org" },
        { code: "PHB2", name: "Player's Handbook II", cat: "Core Expansion", note: "Expanded feats, Knight, Beguiler, Duskblade, Dragon Shaman", url: "https://srd.dndtools.org" },
        { code: "FB", name: "Frostburn", cat: "Environment", note: "Arctic environment rules, cold spells, and gear", url: "https://srd.dndtools.org" },
        { code: "Sand", name: "Sandstorm", cat: "Environment", note: "Desert environment rules, heat and sand spells", url: "https://srd.dndtools.org" },
        { code: "Storm", name: "Stormwrack", cat: "Environment", note: "Naval, seafaring, and aquatic combat rules", url: "https://srd.dndtools.org" },
        { code: "LM", name: "Libris Mortis", cat: "Undead", note: "Undead lore, necromancy spells, and undead feats", url: "https://srd.dndtools.org" },
        { code: "LoM", name: "Lords of Madness", cat: "Aberrations", note: "Mind Flayer, Beholder, and Aberration lore & feats", url: "https://srd.dndtools.org" },
        { code: "BoED", name: "Book of Exalted Deeds", cat: "Alignment", note: "Celestial powers, Exalted Feats, and Vow mechanics", url: "https://srd.dndtools.org" },
        { code: "BoVD", name: "Book of Vile Darkness", cat: "Alignment", note: "Fiendish powers, Vile Damage, and Vile Feats", url: "https://srd.dndtools.org" },
        { code: "XPH", name: "Expanded Psionics Handbook", cat: "Psionics", note: "Psionic powers, classes, and psionic feats", url: "https://www.d20srd.org/index.htm" },
        { code: "RoS", name: "Races of Stone", cat: "Races", note: "Dwarf and Gnome options, Goliath race, exotic armor", url: "https://srd.dndtools.org" },
        { code: "RoD", name: "Races of Destiny", cat: "Races", note: "Human, Half-Elf, Half-Orc, and Illumian options", url: "https://srd.dndtools.org" },
        { code: "RotW", name: "Races of the Wild", cat: "Races", note: "Elf and Halfling mechanics, Raptorans", url: "https://srd.dndtools.org" },
        { code: "RotD", name: "Races of the Dragon", cat: "Races", note: "Dragons, Dragonborn of Bahamut, Kobolds", url: "https://srd.dndtools.org" },
        { code: "HoB", name: "Heroes of Battle", cat: "Campaign", note: "Mass combat, battlefield mechanics, and commander feats", url: "https://srd.dndtools.org" },
        { code: "HoH", name: "Heroes of Horror", cat: "Campaign", note: "Taint, fear & horror mechanics, Dread Necromancer", url: "https://srd.dndtools.org" },
        { code: "Dscape", name: "Dungeonscape", cat: "Exploration", note: "Dungeon hazards, Factotum class, and alternate class features", url: "https://srd.dndtools.org" },
        { code: "Cscape", name: "Cityscape", cat: "Exploration", note: "Urban adventures, contacts, and city variants", url: "https://srd.dndtools.org" },
        { code: "RC", name: "Rules Compendium", cat: "Rules Summary", note: "Definitive consolidated D&D 3.5e rules reference", url: "https://srd.dndtools.org" },
        { code: "PlH", name: "Planar Handbook", cat: "Planar", note: "Planar travel, touchstones, Jovar, and planar gear", url: "https://srd.dndtools.org" },
        { code: "UA", name: "Unearthed Arcana", cat: "Core Expansion", note: "Class variants, flaws, traits, and optional rules", url: "https://www.d20srd.org/index.htm" },
        { code: "ELH", name: "Epic Level Handbook", cat: "Core Expansion", note: "Epic feats, spells, and level 21+ progression", url: "https://www.d20srd.org/index.htm" },
        { code: "CPsi", name: "Complete Psionic", cat: "Psionics", note: "Expanded psionic powers, feats, and classes", url: "https://srd.dndtools.org" },
        { code: "ToM", name: "Tome of Magic", cat: "Subsystems", note: "Pact Magic vestiges, Shadow mysteries, and Truenaming", url: "https://srd.dndtools.org" },
        { code: "MoI", name: "Magic of Incarnum", cat: "Subsystems", note: "Soulmelds, chakra binds, essentia, and Incarnum classes", url: "https://srd.dndtools.org" },
        { code: "DrM", name: "Dragon Magic", cat: "Draconic", note: "Draconic invocations, spells, feats, and Dragonfire Adept", url: "https://srd.dndtools.org" },
        { code: "Drac", name: "Draconomicon", cat: "Draconic", note: "Dragon lore, feats, metabreath, and prestige classes", url: "https://srd.dndtools.org" },
        { code: "ECS", name: "Eberron Campaign & Supplements", cat: "Setting", note: "Eberron races, Warforged, artificer & setting feats", url: "https://srd.dndtools.org" },
        { code: "FRCS", name: "Forgotten Realms & Faerûn", cat: "Setting", note: "Faerûn regional feats, races, and setting splatbooks", url: "https://srd.dndtools.org" },
        { code: "OA", name: "Legacy & Setting Supplements (3.0 / OA)", cat: "Legacy", note: "Oriental Adventures, Savage Species, Dragonlance & Ravenloft", url: "https://srd.dndtools.org" }
      ],
      acronyms: {
        'dm': 'DM', 'pc': 'PC', 'npc': 'NPC', 'ac': 'AC', 'hp': 'HP', 'xp': 'XP',
        'cl': 'CL', 'dc': 'DC', 'sr': 'SR', 'dr': 'DR', 'bab': 'BAB',
        'str': 'STR', 'dex': 'DEX', 'con': 'CON', 'int': 'INT', 'wis': 'WIS', 'cha': 'CHA',
        'fort': 'Fort', 'ref': 'Ref', 'will': 'Will', 'hd': 'HD', 'la': 'LA', 'cr': 'CR',
        'acf': 'ACF', 'ua': 'UA', 'phb': 'PHB', 'dmg': 'DMG', 'mm': 'MM', 'tob': 'ToB',
        'mic': 'MIC', 'spc': 'SpC', 'twf': 'TWF', 'aoo': 'AoO', 'raw': 'RAW', 'sla': 'SLA', 'umd': 'UMD',
        'i': 'I', 'ii': 'II', 'iii': 'III', 'iv': 'IV', 'v': 'V',
        'vi': 'VI', 'vii': 'VII', 'viii': 'VIII', 'ix': 'IX', 'x': 'X'
      },
      actionTypes: ['Standard', 'Move', 'Full-Round', 'Swift', 'Immediate', 'Free', 'Passive'],
      deriveActionType(actionStr, type = '') {
        const act = String(actionStr || '').toLowerCase().trim();
        const t = String(type || '').toLowerCase().trim();
        if (act.includes('immediate')) return 'Immediate';
        if (act.includes('swift')) return 'Swift';
        if (act.includes('full-round') || act.includes('full attack') || act.includes('full')) return 'Full-Round';
        if (act.includes('standard') || act.includes('attack') || act.includes('cast')) return 'Standard';
        if (act.includes('move')) return 'Move';
        if (act.includes('free')) return 'Free';
        if (act.includes('passive') || act.includes('continuous') || act.includes('none')) return 'Passive';
        if (t === 'spell' || t === 'maneuver') return 'Standard';
        return 'Passive';
      },
      webSearchRejectSystemRe: /(?:^|[^a-z0-9])(d20pfsrd|pathfinder|pf1e|5e|dnd5e|5th\s+edition)(?:[^a-z0-9]|$)/i,
      webSearchRejectBodyRe: /\b(?:5th edition|pathfinder rpg|d20pfsrd)\b/i
    }
  };

  if (root) {
    if (root.RulesetRegistry && typeof root.RulesetRegistry.registerPlugin === 'function') {
      root.RulesetRegistry.registerPlugin(DnD35Ruleset);
    }
    if (root.RuleEngine && typeof root.RuleEngine.registerRuleset === 'function') {
      root.RuleEngine.registerRuleset(DnD35Ruleset);
    } else if (root.RuleEngine && root.RuleEngine.rulesets) {
      root.RuleEngine.rulesets.dnd35 = DnD35Ruleset;
    }
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DnD35Ruleset;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
