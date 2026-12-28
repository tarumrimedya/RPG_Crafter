/**
 * ============================================================================
 * PF1e (OGL 1.0a) Official Ruleset Plugin (`rulesets/pf1.js`)
 * ============================================================================
 * Standalone pluggable system physics & canonical taxonomies for PF1e (CRB, APG, B1).
 * Shares pure d20 math exclusively via `rulesets/_d20_core.js` — zero inheritance
 * from `rulesets/dnd35.js`.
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

  // Exact 35 official PF1e CRB skills
  const SKILLS = [
    ['Acrobatics', 'dex'],
    ['Appraise', 'int'],
    ['Bluff', 'cha'],
    ['Climb', 'str'],
    ['Craft', 'int'],
    ['Diplomacy', 'cha'],
    ['Disable Device', 'dex'],
    ['Disguise', 'cha'],
    ['Escape Artist', 'dex'],
    ['Fly', 'dex'],
    ['Handle Animal', 'cha'],
    ['Heal', 'wis'],
    ['Intimidate', 'cha'],
    ['Knowledge (Arcana)', 'int'],
    ['Knowledge (Dungeoneering)', 'int'],
    ['Knowledge (Engineering)', 'int'],
    ['Knowledge (Geography)', 'int'],
    ['Knowledge (History)', 'int'],
    ['Knowledge (Local)', 'int'],
    ['Knowledge (Nature)', 'int'],
    ['Knowledge (Nobility)', 'int'],
    ['Knowledge (Planes)', 'int'],
    ['Knowledge (Religion)', 'int'],
    ['Linguistics', 'int'],
    ['Perception', 'wis'],
    ['Perform', 'cha'],
    ['Profession', 'wis'],
    ['Ride', 'dex'],
    ['Sense Motive', 'wis'],
    ['Sleight of Hand', 'dex'],
    ['Spellcraft', 'int'],
    ['Stealth', 'dex'],
    ['Survival', 'wis'],
    ['Swim', 'str'],
    ['Use Magic Device', 'cha']
  ];

  // Official PF1e bonus types (CRB p.208 & APG Traits): Trait does NOT stack with Trait
  const BONUS_TYPES = [
    { id: 'Untyped', stacks: true },
    { id: 'Dodge', stacks: true, lostFF: true },
    { id: 'Circumstance', stacks: true },
    { id: 'Penalty', stacks: true },
    { id: 'Racial', stacks: true },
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
    { id: 'Trait' }
  ];

  const DAMAGE_TYPES = [
    'Slashing', 'Piercing', 'Bludgeoning',
    'Fire', 'Cold', 'Acid', 'Electricity', 'Sonic', 'Force',
    'Good', 'Evil', 'Lawful', 'Chaotic', 'Positive', 'Negative',
    'Precision', 'Bleed', 'Nonlethal', 'Untyped', 'Healing'
  ];

  const ENERGY_TYPES = ['Fire', 'Cold', 'Acid', 'Electricity', 'Sonic', 'Force'];

  const CREATURE_SIZES = _core.CREATURE_SIZES;
  const SIZE_AC_ATTACK_MODS = _core.SIZE_AC_ATTACK_MODS;

  // PF1e CMB / CMD special size modifier (CRB Table 8-1, p.179)
  const SIZE_GRAPPLE_MODS = {
    Fine: -8, Diminutive: -4, Tiny: -2, Small: -1, Medium: 0, Large: 1, Huge: 2, Gargantuan: 4, Colossal: 8
  };

  // PF1e Stealth size modifier (CRB p.106)
  const SIZE_HIDE_MODS = {
    Fine: 16, Diminutive: 12, Tiny: 8, Small: 4, Medium: 0, Large: -4, Huge: -8, Gargantuan: -12, Colossal: -16
  };

  // PF1e CRB armor table (p.151)
  const SRD_ARMORS = {
    'padded': { armor: 1, maxDex: 8, acp: 0, type: 'Light' },
    'leather': { armor: 2, maxDex: 6, acp: 0, type: 'Light' },
    'leather armor': { armor: 2, maxDex: 6, acp: 0, type: 'Light' },
    'studded leather': { armor: 3, maxDex: 5, acp: -1, type: 'Light' },
    'studded leather armor': { armor: 3, maxDex: 5, acp: -1, type: 'Light' },
    'chain shirt': { armor: 4, maxDex: 4, acp: -2, type: 'Light' },
    'hide': { armor: 4, maxDex: 4, acp: -3, type: 'Medium' },
    'hide armor': { armor: 4, maxDex: 4, acp: -3, type: 'Medium' },
    'scale mail': { armor: 5, maxDex: 3, acp: -4, type: 'Medium' },
    'chainmail': { armor: 6, maxDex: 2, acp: -5, type: 'Medium' },
    'breastplate': { armor: 6, maxDex: 3, acp: -4, type: 'Medium' },
    'splint mail': { armor: 7, maxDex: 0, acp: -7, type: 'Heavy' },
    'banded mail': { armor: 7, maxDex: 1, acp: -6, type: 'Heavy' },
    'half-plate': { armor: 8, maxDex: 0, acp: -7, type: 'Heavy' },
    'full plate': { armor: 9, maxDex: 1, acp: -6, type: 'Heavy' }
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

  // All 17 PF1e CRB + APG base classes
  const CLASS_PROFICIENCIES = {
    'alchemist': { weapons: { simple: true, martial: false, specific: ['bomb'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'barbarian': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'bard': { weapons: { simple: true, martial: false, specific: ['longsword', 'rapier', 'sap', 'short sword', 'shortbow', 'whip'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: true, tower: false } },
    'cavalier': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: false } },
    'cleric': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'druid': { weapons: { simple: false, martial: false, specific: ['club', 'dagger', 'dart', 'quarterstaff', 'scimitar', 'scythe', 'sickle', 'shortspear', 'sling', 'spear'] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'fighter': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: true } },
    'inquisitor': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'longbow', 'repeating crossbow', 'shortbow'] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'monk': { weapons: { simple: false, martial: false, specific: ['brass knuckles', 'cestus', 'club', 'crossbow', 'light crossbow', 'heavy crossbow', 'dagger', 'handaxe', 'javelin', 'kama', 'nunchaku', 'quarterstaff', 'sai', 'shortspear', 'short sword', 'shuriken', 'siangham', 'sling', 'spear', 'unarmed strike'] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'oracle': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'paladin': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: false } },
    'ranger': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'rogue': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'rapier', 'sap', 'shortbow', 'short sword'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'sorcerer': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'summoner': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'witch': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'wizard': { weapons: { simple: false, martial: false, specific: ['club', 'dagger', 'heavy crossbow', 'light crossbow', 'quarterstaff'] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'antipaladin': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: false } },
    'arcanist': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'barbarian-unchained': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'bloodrager': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'brawler': { weapons: { simple: true, martial: false, specific: ['handaxe', 'short sword', 'cestus', 'brass knuckles', 'unarmed strike'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: true, tower: false } },
    'gunslinger': { weapons: { simple: true, martial: true, specific: ['firearm', 'pistol', 'musket', 'blunderbuss', 'rifle', 'revolver', 'shotgun', 'pepperbox'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'hunter': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'investigator': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'rapier', 'sap', 'shortbow', 'short sword', 'sword cane'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'kineticist': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'magus': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'medium': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: false, tower: false } },
    'mesmerist': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'sap', 'sword cane', 'whip'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'monk-unchained': { weapons: { simple: false, martial: false, specific: ['brass knuckles', 'cestus', 'club', 'crossbow', 'dagger', 'handaxe', 'javelin', 'kama', 'nunchaku', 'quarterstaff', 'sai', 'shortspear', 'short sword', 'shuriken', 'siangham', 'sling', 'spear', 'unarmed strike'] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'ninja': { weapons: { simple: true, martial: false, specific: ['kama', 'katana', 'kusarigama', 'nunchaku', 'sai', 'shortbow', 'short sword', 'shuriken', 'siangham', 'wakizashi'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'occultist': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'psychic': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: false, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'rogue-unchained': { weapons: { simple: true, martial: false, specific: ['hand crossbow', 'rapier', 'sap', 'shortbow', 'short sword'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'samurai': { weapons: { simple: true, martial: true, specific: ['katana', 'naginata', 'wakizashi'] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: false } },
    'shaman': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: false, tower: false } },
    'skald': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'slayer': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: false }, shields: { shield: true, tower: false } },
    'spiritualist': { weapons: { simple: true, martial: false, specific: ['kukri', 'sap', 'scythe'] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'summoner-unchained': { weapons: { simple: true, martial: false, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: false, tower: false } },
    'swashbuckler': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: false, heavy: false }, shields: { shield: true, tower: false } },
    'warpriest': { weapons: { simple: true, martial: true, specific: [] }, armors: { light: true, medium: true, heavy: true }, shields: { shield: true, tower: false } }
  };

  const MANEUVER_KEYS = ['grapple', 'trip', 'disarm', 'sunder', 'bullRush', 'overrun', 'dirtyTrick', 'drag', 'reposition', 'steal'];

  const STAT_SWAP_TARGET_GROUPS = [
    ['Attack & Maneuvers', [
      ['atk.melee.abilityMod', 'Melee Attack Ability (Default: STR)', 'str'],
      ['atk.ranged.abilityMod', 'Ranged Attack Ability (Default: DEX)', 'dex'],
      ['atk.thrown.abilityMod', 'Thrown Weapon Attack Ability (Default: DEX)', 'dex'],
      ['atk.touch.abilityMod', 'Touch Attack Ability (Default: STR / DEX)', 'dex'],
      ['cmb.abilityMod', 'Combat Maneuver Bonus Ability (Default: STR / DEX if Tiny-)', 'str'],
      ['cmd.abilityMod', 'Combat Maneuver Defense Ability (Default: STR + DEX)', 'str']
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
      ['concentration.abilityMod', 'Concentration Ability (Default: Casting Ability)', 'int'],
      ['choice.skill.1.abilityMod', 'Chosen Skill (@Choice) Key Ability', 'wis']
    ].concat(SKILLS.map((s) => {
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
    ['finessable', 'Light & Finesse Weapons'],
    ['chosen_weapon', 'Chosen Weapon (@Choice)'],
    ['one_handed_or_light', 'One-Handed & Light Weapons'],
    ['light_or_no_armor', 'In Light or No Armor'],
    ['not_flat_footed', 'While Not Flat-Footed'],
    ['mind_affecting', 'vs. Mind-Affecting Effects Only']
  ];

  const RULE_SWITCH_FLAGS = [
    ['noAutoFailFortSaveOnNat1', 'Do Not Auto-Fail Fortitude Save on Natural 1'],
    ['shieldToTouchAc', 'Shield AC Bonus Applies to Touch AC'],
    ['naturalSpell', 'Cast Spells While in Wild Shape (Natural Spell)'],
    ['uncannyDodge', 'Retain DEX Bonus to AC When Flat-Footed (Uncanny Dodge)'],
    ['ignoreArmorSpeedPenalty', 'Ignore Medium/Heavy Armor Speed Reduction'],
    ['oneHandedOffHandAsLight', 'Treat One-Handed Off-Hand Weapon as Light'],
    ['tacticalSlider', 'Enable Tactical Combat Toggles (Power Attack / Deadly Aim / Combat Expertise)'],
    ['agileManeuvers', 'Use DEX Instead of STR for CMB (Agile Maneuvers)'],
    ['weaponFinesse', 'Use DEX Instead of STR on Light/Finesse Melee Attacks'],
    ['keen', 'Keen (Doubles Weapon Critical Threat Range)'],
    ['freedomOfMovement', 'Freedom of Movement (Ignore Paralysis / Grapple / Difficult Terrain)'],
    ['extraAttackFullAttack', '+1 Extra Attack on Full Attack (Haste / Speed)'],
    ['seeInvisibility', 'See Invisibility (Detect Invisible & Ethereal)'],
    ['trueSeeing', 'True Seeing (See Through Illusions & Darkness)']
  ];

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
    { flag: 'freedomOfMovement', id: 'flag_freedom_of_movement', immKey: 'freedom_of_movement', label: 'Freedom of Mov.', title: 'Freedom of Movement', tone: 'is-immune', note: 'Grapple and pin attempts automatically fail; auto-escape grapple/pin, ignore paralysis and magical movement impediments, and move normally underwater.' },
    { flag: 'improvedEvasion', id: 'flag_improved_evasion', label: 'Improved Evasion', title: 'Improved Evasion', tone: 'is-immune', note: 'Take no damage on a successful Reflex save and only half damage on a failed save (Light or No Armor; not while helpless).' },
    { flag: 'evasion', id: 'flag_evasion', supersededBy: 'improvedEvasion', label: 'Evasion', title: 'Evasion', tone: 'is-immune', note: 'Take no damage instead of half on a successful Reflex save (Light or No Armor; not while helpless).' },
    { flag: 'noAutoFailFortSaveOnNat1', id: 'flag_fort_no_nat1', label: 'Fort: No Nat 1', title: 'No Auto-Fail on Fortitude Nat 1', tone: 'is-rule', note: 'A natural 1 on a Fortitude saving throw is not an automatic failure.' },
    { flag: 'improvedUncannyDodge', id: 'flag_improved_uncanny_dodge', label: 'Imp. Uncanny Dodge', title: 'Improved Uncanny Dodge', tone: 'is-rule', note: 'Cannot be flanked except by a rogue with four more rogue levels.' },
    { flag: 'uncannyDodge', id: 'flag_uncanny_dodge', label: 'Uncanny Dodge', title: 'Uncanny Dodge', tone: 'is-rule', note: 'Cannot be caught flat-footed and keep your Dexterity bonus to AC against invisible attackers (still lost if immobilized).' },
    { flag: 'shieldToTouchAc', id: 'flag_shield_touch_ac', label: 'Shield → Touch', title: 'Shield Bonus to Touch AC', tone: 'is-rule', note: 'Apply shield bonus to AC against touch attacks.' },
    { flag: 'trueSeeing', id: 'flag_true_seeing', senseKey: 'true seeing', icon: '👁️', label: '👁️ True Seeing', title: 'True Seeing', tone: 'is-sense', note: 'See all things as they actually are through illusions, darkness, polymorph, and invisibility.' },
    { flag: 'seeInvisibility', id: 'flag_see_invisibility', supersededBy: 'trueSeeing', senseKey: 'see invisibility', icon: '👁️', label: '👁️ See Invisibility', title: 'See Invisibility', tone: 'is-sense', note: 'See creatures or objects that are invisible or ethereal.' }
  ];

  const RULE_SWITCH_PARAMS_SCHEMA = {};

  // CRB + APG Metamagic (PF1 Persistent = +2 slot, targets save twice; NOT 24h)
  const METAMAGIC_TRANSFORMS = {
    empower:    { id: 'empower',    label: 'Empower (x1.5 Variable)',       shortLabel: 'Empowered',   defaultSlotAdj: 2, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: 'empower',  durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    maximize:   { id: 'maximize',   label: 'Maximize Dice',                 shortLabel: 'Maximized',   defaultSlotAdj: 3, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: 'maximize', durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    quicken:    { id: 'quicken',    label: 'Quicken (Swift Action)',        shortLabel: 'Quickened',   defaultSlotAdj: 4, variableSlot: false, raisesSaveDc: false, actionOverride: 'Swift Action', damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    extend:     { id: 'extend',     label: 'Extend (x2 Duration)',          shortLabel: 'Extended',    defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 2, rangeMultiplier: 1, areaMultiplier: 1 },
    persistent: { id: 'persistent', label: 'Persistent (Save Twice)',       shortLabel: 'Persistent',  defaultSlotAdj: 2, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    enlarge:    { id: 'enlarge',    label: 'Enlarge (x2 Range)',            shortLabel: 'Enlarged',    defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 2, areaMultiplier: 1 },
    widen:      { id: 'widen',      label: 'Widen (x2 Area)',               shortLabel: 'Widened',     defaultSlotAdj: 3, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 2 },
    heighten:   { id: 'heighten',   label: 'Heighten (+Save DC / Level)',   shortLabel: 'Heightened',  defaultSlotAdj: 0, variableSlot: true,  raisesSaveDc: true,  actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    dazing:     { id: 'dazing',     label: 'Dazing (+3, Daze on Failed Save)', shortLabel: 'Dazing',   defaultSlotAdj: 3, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    elemental:  { id: 'elemental',  label: 'Elemental (+1, Swap Energy)',   shortLabel: 'Elemental',   defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
    reach:      { id: 'reach',      label: 'Reach (+1/step Range)',         shortLabel: 'Reach',       defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 2, areaMultiplier: 1 },
    selective:  { id: 'selective',  label: 'Selective (+1, Exclude Allies)', shortLabel: 'Selective',  defaultSlotAdj: 1, variableSlot: false, raisesSaveDc: false, actionOverride: null,           damageMode: null,       durationMultiplier: 1, rangeMultiplier: 1, areaMultiplier: 1 },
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

  function resolveMetamagicDamageMode(transforms) {
    const set = new Set((Array.isArray(transforms) ? transforms : []).map(t => String(t || '').trim()));
    const hasMax = set.has('maximize');
    const hasEmp = set.has('empower');
    if (hasMax && hasEmp) return 'maximize_and_empower';
    if (hasMax) return 'maximize';
    if (hasEmp) return 'empower';
    return 'normal';
  }

  const CASTING_KNOWN_SOURCES = ['spellbook', 'fullList', 'knownList'];
  const SPELLBOOK_SOURCES = ['levelUp', 'scribed', 'scroll', 'familiar'];
  const DEFAULT_KNOWN_SOURCE_BY_CLASS_ID = {
    'cls-wizard': 'spellbook',
    'cls-alchemist': 'spellbook',
    'cls-witch': 'spellbook',
    'cls-cleric': 'fullList',
    'cls-druid': 'fullList',
    'cls-paladin': 'fullList',
    'cls-ranger': 'fullList',
    'cls-sorcerer': 'knownList',
    'cls-bard': 'knownList',
    'cls-oracle': 'knownList',
    'cls-inquisitor': 'knownList',
    'cls-summoner': 'knownList',
    'cls-arcanist': 'spellbook',
    'cls-magus': 'spellbook',
    'cls-investigator': 'spellbook',
    'cls-shaman': 'fullList',
    'cls-warpriest': 'fullList',
    'cls-bloodrager': 'knownList',
    'cls-hunter': 'knownList',
    'cls-skald': 'knownList',
    'cls-summoner-unchained': 'knownList',
    'cls-psychic': 'knownList',
    'cls-occultist': 'knownList',
    'cls-spiritualist': 'knownList',
    'cls-mesmerist': 'knownList',
    'cls-medium': 'knownList'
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
    if (/\b(wizard|alchemist|witch)\b/.test(nameLow)) return 'spellbook';
    if (/\b(cleric|druid|paladin|ranger)\b/.test(nameLow)) return 'fullList';
    if (/\b(sorcerer|bard|oracle|inquisitor|summoner)\b/.test(nameLow)) return 'knownList';
    if (sc && sc.type && sc.type !== 'none') {
      if (sc.spontaneous) return 'knownList';
      if (String(sc.type).toLowerCase() === 'divine') return 'fullList';
      if (String(sc.type).toLowerCase() === 'arcane' || String(sc.type).toLowerCase() === 'alchemy') return 'spellbook';
      return 'knownList';
    }
    return null;
  }

  // PF1e CRB p.41 / p.50: Orisons (Lv 0) cannot convert to Cure/Inflict/SNA
  const DIVINE_SPONTANEOUS_CLASS_RULES = {
    'cls-cleric': { kind: 'cleric_energy', minLevel: 1, maxLevel: 9, allowDomainSlot: false },
    'cls-druid': { kind: 'druid_sna', minLevel: 1, maxLevel: 9, allowDomainSlot: false }
  };

  const DIVINE_SPONTANEOUS_TABLES = {
    cure: [
      null,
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
      null,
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
    if (!Number.isFinite(numLvl) || numLvl < 1 || numLvl > 9) return null;
    const slotLvl = Math.floor(numLvl);
    const reqTarget = (opts && opts.targetLevel !== undefined && opts.targetLevel !== null && Number.isFinite(Number(opts.targetLevel)))
      ? Math.min(slotLvl, Math.max(1, Math.floor(Number(opts.targetLevel))))
      : slotLvl;
    const cl = Math.max(1, Math.floor(Number(effectiveCl) || 1));

    if (type === 'sna') {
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

    if (type === 'cure' || type === 'inflict') {
      const targetLvl = Math.min(8, reqTarget);
      const entry = DIVINE_SPONTANEOUS_TABLES[type][targetLvl];
      if (!entry) return null;
      const formula = `${entry.diceCount}d8+${Math.min(cl, entry.capMult)}`;
      return {
        conversionType: type,
        id: entry.id,
        name: entry.name,
        targetLevel: entry.level,
        slotLevel: slotLvl,
        formula,
        effectType: entry.effectType,
        shortLabel: `${entry.shortPrefix} (${formula})`,
        compactLabel: type === 'inflict' ? `Inf ${formula}` : `Cure ${formula}`,
        icon: entry.icon,
        actionType: entry.actionType,
        castingTime: entry.castingTime
      };
    }

    return null;
  }

  const ENTITY_KINDS = ['animal_companion', 'familiar', 'special_mount', 'eidolon', 'phantom'];
  const ARCANE_SPELLCASTING_CLASSES = ['wizard', 'sorcerer', 'bard', 'witch', 'summoner', 'magus', 'arcanist', 'bloodrager', 'skald', 'summoner-unchained'];

  const DEFAULT_ENTITY_LEVEL_FORMULAS = {
    animal_companion: '@classes.druid.level + (@classes.ranger.level >= 4 ? (@classes.ranger.level - 3) : 0)',
    familiar: '@classes.wizard.level + @classes.sorcerer.level + @classes.witch.level',
    special_mount: '@classes.paladin.level + @classes.cavalier.level',
    eidolon: '@classes.summoner.level',
    phantom: '@classes.spiritualist.level'
  };

  const DEFAULT_ENTITY_ELIGIBILITY = {
    animal_companion: {
      label: 'Animal Companion',
      prerequisite: 'Requires Druid 1+, Ranger 4+, or an Animal Companion grant.',
      formula: '(@classes.druid.level >= 1 || @classes.ranger.level >= 4) ? 1 : 0'
    },
    familiar: {
      label: 'Familiar',
      prerequisite: 'Requires Wizard 1+, Sorcerer 1+, Witch 1+, or a Familiar grant.',
      formula: '(@classes.wizard.level >= 1 || @classes.sorcerer.level >= 1 || @classes.witch.level >= 1) ? 1 : 0'
    },
    special_mount: {
      label: 'Mount',
      prerequisite: 'Requires Paladin 5+, Cavalier 1+, or a Mount grant.',
      formula: '(@classes.paladin.level >= 5 || @classes.cavalier.level >= 1) ? 1 : 0'
    },
    eidolon: {
      label: 'Eidolon',
      prerequisite: 'Requires Summoner 1+.',
      formula: '@classes.summoner.level >= 1 ? 1 : 0'
    },
    phantom: {
      label: 'Phantom',
      prerequisite: 'Requires Spiritualist 1+.',
      formula: '@classes.spiritualist.level >= 1 ? 1 : 0'
    }
  };

  // PF1e CRB p.51 Wild Shape progression (unlocks at Druid 4)
  function getWildShapeProfile(druidLevel, hasElementalFlag) {
    const lvl = Math.max(0, Math.floor(Number(druidLevel) || 0));
    const dailyUses = lvl >= 20 ? 99 : (lvl >= 4 ? (1 + Math.floor((lvl - 4) / 2)) : 0);
    const allowedTypes = lvl >= 4 ? ['Animal'] : [];
    if (lvl >= 6 || hasElementalFlag) allowedTypes.push('Elemental');
    if (lvl >= 8) allowedTypes.push('Plant');
    const allowedSizes = [];
    if (lvl >= 4) allowedSizes.push('Small', 'Medium');
    if (lvl >= 6) allowedSizes.push('Tiny', 'Large');
    if (lvl >= 8) allowedSizes.push('Diminutive', 'Huge');
    const elementalAllowedSizes = [];
    if (lvl >= 6) elementalAllowedSizes.push('Small');
    if (lvl >= 8) elementalAllowedSizes.push('Medium');
    if (lvl >= 10) elementalAllowedSizes.push('Large');
    if (lvl >= 12) elementalAllowedSizes.push('Huge');
    return {
      effectiveLevel: lvl,
      maxHd: lvl,
      durationHours: lvl,
      dailyUses,
      elementalDailyUses: lvl >= 6 ? dailyUses : 0,
      allowedTypes,
      allowedSizes,
      elementalAllowedSizes
    };
  }

  // PF1e OGL 1.0a Book Codes (CRB, APG, B1 only)
  const CHUNK_BOOK_CODE = {
    'srd_archetypes.json': 'APG',
    'srd_monsters.json': 'B1'
  };

  const BOOK_SOURCE_PATTERNS = [
    [/custom|homebrew|dm boon|campaign pack/i, 'CUSTOM'],
    [/advanced player'?s guide|\bapg\b|pzo1115/i, 'APG'],
    [/bestiary\s*1\b|\bb1\b|pzo1112|bestiary/i, 'B1'],
    [/core rulebook|\bcrb\b|pzo1110|\bprd\b|\bsrd\b/i, 'CRB']
  ];

  const SKILL_MODEL = {
    hasConsolidationToggle: false,
    classSkillTrainedBonus: 3,
    firstLevelMultiplier: 1,
    hasCrossClassHalfRanks: false,
    maxRankOffset: 0,
    swimDoubleAcp: false,
    corePlaySkills: ['Perception', 'Stealth', 'Acrobatics', 'Sense Motive'],
    corePlaySkillLabels: {},
    dmQuickSkills: {
      consolidated: [
        { key: 'perception', name: 'Perception', stat: 'wis', acp: false, aliases: ['perception'] },
        { key: 'sense_motive', name: 'Sense Motive', stat: 'wis', acp: false, aliases: ['sense_motive', 'sense motive'] },
        { key: 'stealth', name: 'Stealth', stat: 'dex', acp: true, aliases: ['stealth'] },
        { key: 'acrobatics', name: 'Acrobatics', stat: 'dex', acp: true, aliases: ['acrobatics'] }
      ],
      standard: [
        { key: 'perception', name: 'Perception', stat: 'wis', acp: false, aliases: ['perception'] },
        { key: 'sense_motive', name: 'Sense Motive', stat: 'wis', acp: false, aliases: ['sense_motive', 'sense motive'] },
        { key: 'stealth', name: 'Stealth', stat: 'dex', acp: true, aliases: ['stealth'] },
        { key: 'acrobatics', name: 'Acrobatics', stat: 'dex', acp: true, aliases: ['acrobatics'] },
        { key: 'fly', name: 'Fly', stat: 'dex', acp: true, aliases: ['fly'] },
        { key: 'linguistics', name: 'Linguistics', stat: 'int', acp: false, aliases: ['linguistics'] }
      ]
    },
    companionDefaultSkills: [
      { key: 'acrobatics', name: 'Acrobatics', stat: 'dex' },
      { key: 'climb', name: 'Climb', stat: 'str' },
      { key: 'fly', name: 'Fly', stat: 'dex' },
      { key: 'perception', name: 'Perception', stat: 'wis' },
      { key: 'stealth', name: 'Stealth', stat: 'dex' },
      { key: 'swim', name: 'Swim', stat: 'str' },
      { key: 'survival', name: 'Survival', stat: 'wis' }
    ],
    companionFallbackClassKeys: ['acrobatics', 'climb', 'fly', 'perception', 'stealth', 'swim']
  };

  // PF1e CRB Table 3-8 Animal Companion Progression (Levels 1-20; NA/Str-Dex/Tricks step at L3, L6, L9, L12, L15, L18)
  const ANIMAL_COMPANION_TABLE = [
    null,
    { hd: 2,  bab: 1,  fort: 3, ref: 3, will: 0, skills: 2,  feats: 1, natArmor: 0,  strDex: 0, tricks: 1, special: ['Link', 'Share Spells'] },
    { hd: 3,  bab: 2,  fort: 3, ref: 3, will: 1, skills: 3,  feats: 2, natArmor: 0,  strDex: 0, tricks: 1, special: [] },
    { hd: 3,  bab: 2,  fort: 3, ref: 3, will: 1, skills: 3,  feats: 2, natArmor: 2,  strDex: 1, tricks: 2, special: ['Evasion'] },
    { hd: 4,  bab: 3,  fort: 4, ref: 4, will: 1, skills: 4,  feats: 2, natArmor: 2,  strDex: 1, tricks: 2, special: ['Ability Score Increase'] },
    { hd: 5,  bab: 3,  fort: 4, ref: 4, will: 1, skills: 5,  feats: 3, natArmor: 2,  strDex: 1, tricks: 2, special: [] },
    { hd: 6,  bab: 4,  fort: 5, ref: 5, will: 2, skills: 6,  feats: 3, natArmor: 4,  strDex: 2, tricks: 3, special: ['Devotion'] },
    { hd: 6,  bab: 4,  fort: 5, ref: 5, will: 2, skills: 6,  feats: 3, natArmor: 4,  strDex: 2, tricks: 3, special: [] },
    { hd: 7,  bab: 5,  fort: 5, ref: 5, will: 2, skills: 7,  feats: 4, natArmor: 4,  strDex: 2, tricks: 3, special: [] },
    { hd: 8,  bab: 6,  fort: 6, ref: 6, will: 2, skills: 8,  feats: 4, natArmor: 6,  strDex: 3, tricks: 4, special: ['Ability Score Increase', 'Multiattack'] },
    { hd: 9,  bab: 6,  fort: 6, ref: 6, will: 3, skills: 9,  feats: 5, natArmor: 6,  strDex: 3, tricks: 4, special: [] },
    { hd: 9,  bab: 6,  fort: 6, ref: 6, will: 3, skills: 9,  feats: 5, natArmor: 6,  strDex: 3, tricks: 4, special: [] },
    { hd: 10, bab: 7,  fort: 7, ref: 7, will: 3, skills: 10, feats: 5, natArmor: 8,  strDex: 4, tricks: 5, special: [] },
    { hd: 11, bab: 8,  fort: 7, ref: 7, will: 3, skills: 11, feats: 6, natArmor: 8,  strDex: 4, tricks: 5, special: [] },
    { hd: 12, bab: 9,  fort: 8, ref: 8, will: 4, skills: 12, feats: 6, natArmor: 8,  strDex: 4, tricks: 5, special: ['Ability Score Increase'] },
    { hd: 12, bab: 9,  fort: 8, ref: 8, will: 4, skills: 12, feats: 6, natArmor: 10, strDex: 5, tricks: 6, special: ['Improved Evasion'] },
    { hd: 13, bab: 9,  fort: 8, ref: 8, will: 4, skills: 13, feats: 7, natArmor: 10, strDex: 5, tricks: 6, special: [] },
    { hd: 14, bab: 10, fort: 9, ref: 9, will: 4, skills: 14, feats: 7, natArmor: 10, strDex: 5, tricks: 6, special: [] },
    { hd: 15, bab: 11, fort: 9, ref: 9, will: 5, skills: 15, feats: 8, natArmor: 12, strDex: 6, tricks: 7, special: [] },
    { hd: 15, bab: 11, fort: 9, ref: 9, will: 5, skills: 15, feats: 8, natArmor: 12, strDex: 6, tricks: 7, special: [] },
    { hd: 16, bab: 12, fort: 10, ref: 10, will: 5, skills: 16, feats: 8, natArmor: 12, strDex: 6, tricks: 7, special: ['Ability Score Increase'] }
  ];

  // APG Table 2-9 Eidolon Base Statistics (Levels 1-20)
  const EIDOLON_TABLE = [
    null,
    { hd: 1,  bab: 1,  goodSave: 2,  badSave: 0, skills: 4,  feats: 1, armorBonus: 0,  strDex: 0, evoPool: 3,  maxAttacks: 3, special: ['Darkvision', 'Link', 'Share Spells'] },
    { hd: 2,  bab: 2,  goodSave: 3,  badSave: 0, skills: 8,  feats: 1, armorBonus: 2,  strDex: 1, evoPool: 4,  maxAttacks: 3, special: ['Evasion'] },
    { hd: 3,  bab: 3,  goodSave: 3,  badSave: 1, skills: 12, feats: 2, armorBonus: 2,  strDex: 1, evoPool: 5,  maxAttacks: 3, special: [] },
    { hd: 3,  bab: 3,  goodSave: 3,  badSave: 1, skills: 12, feats: 2, armorBonus: 2,  strDex: 1, evoPool: 7,  maxAttacks: 4, special: [] },
    { hd: 4,  bab: 4,  goodSave: 4,  badSave: 1, skills: 16, feats: 2, armorBonus: 4,  strDex: 2, evoPool: 8,  maxAttacks: 4, special: ['Ability Score Increase'] },
    { hd: 5,  bab: 5,  goodSave: 4,  badSave: 1, skills: 20, feats: 3, armorBonus: 4,  strDex: 2, evoPool: 9,  maxAttacks: 4, special: ['Devotion'] },
    { hd: 6,  bab: 6,  goodSave: 5,  badSave: 2, skills: 24, feats: 3, armorBonus: 6,  strDex: 3, evoPool: 10, maxAttacks: 4, special: [] },
    { hd: 6,  bab: 6,  goodSave: 5,  badSave: 2, skills: 24, feats: 3, armorBonus: 6,  strDex: 3, evoPool: 11, maxAttacks: 4, special: [] },
    { hd: 7,  bab: 7,  goodSave: 5,  badSave: 2, skills: 28, feats: 4, armorBonus: 6,  strDex: 3, evoPool: 13, maxAttacks: 5, special: ['Multiattack'] },
    { hd: 8,  bab: 8,  goodSave: 6,  badSave: 2, skills: 32, feats: 4, armorBonus: 8,  strDex: 4, evoPool: 14, maxAttacks: 5, special: ['Ability Score Increase'] },
    { hd: 9,  bab: 9,  goodSave: 6,  badSave: 3, skills: 36, feats: 5, armorBonus: 8,  strDex: 4, evoPool: 15, maxAttacks: 5, special: [] },
    { hd: 9,  bab: 9,  goodSave: 6,  badSave: 3, skills: 36, feats: 5, armorBonus: 10, strDex: 5, evoPool: 16, maxAttacks: 5, special: [] },
    { hd: 10, bab: 10, goodSave: 7,  badSave: 3, skills: 40, feats: 5, armorBonus: 10, strDex: 5, evoPool: 17, maxAttacks: 5, special: [] },
    { hd: 11, bab: 11, goodSave: 7,  badSave: 3, skills: 44, feats: 6, armorBonus: 10, strDex: 5, evoPool: 19, maxAttacks: 6, special: ['Improved Evasion'] },
    { hd: 12, bab: 12, goodSave: 8,  badSave: 4, skills: 48, feats: 6, armorBonus: 12, strDex: 6, evoPool: 20, maxAttacks: 6, special: ['Ability Score Increase'] },
    { hd: 12, bab: 12, goodSave: 8,  badSave: 4, skills: 48, feats: 6, armorBonus: 12, strDex: 6, evoPool: 21, maxAttacks: 6, special: [] },
    { hd: 13, bab: 13, goodSave: 8,  badSave: 4, skills: 52, feats: 7, armorBonus: 14, strDex: 7, evoPool: 22, maxAttacks: 6, special: [] },
    { hd: 14, bab: 14, goodSave: 9,  badSave: 4, skills: 56, feats: 7, armorBonus: 14, strDex: 7, evoPool: 23, maxAttacks: 6, special: [] },
    { hd: 15, bab: 15, goodSave: 9,  badSave: 5, skills: 60, feats: 8, armorBonus: 14, strDex: 7, evoPool: 25, maxAttacks: 7, special: [] },
    { hd: 15, bab: 15, goodSave: 9,  badSave: 5, skills: 60, feats: 8, armorBonus: 16, strDex: 8, evoPool: 26, maxAttacks: 7, special: ['Ability Score Increase'] }
  ];

  // Unchained Summoner Eidolon Subtypes (PU p.28-36, OGL core subset)
  const UNCHAINED_EIDOLON_SUBTYPES = {
    angel: {
      id: 'angel', name: 'Angel', alignment: 'NG',
      freeEvolutions: ['skilled'],
      resistances: { acid: 10, cold: 10 },
      highLevelResistances: { electricity: 10, fire: 10 },
      dr: { value: 5, bypass: 'evil', minLevel: 8 },
      traits: ['Darkvision 60 ft.', 'Low-Light Vision', '+4 save vs. poison']
    },
    demon: {
      id: 'demon', name: 'Demon', alignment: 'CE',
      freeEvolutions: ['resistance'],
      resistances: { fire: 10 },
      dr: { value: 5, bypass: 'cold iron or good', minLevel: 8 },
      traits: ['Darkvision 60 ft.', 'Telepathy 100 ft.']
    },
    fey: {
      id: 'fey', name: 'Fey', alignment: 'CN',
      freeEvolutions: ['low_light_vision'],
      resistances: {},
      dr: { value: 5, bypass: 'cold iron', minLevel: 8 },
      traits: ['Low-Light Vision', 'Fey Magic']
    },
    elemental: {
      id: 'elemental', name: 'Elemental', alignment: 'N',
      freeEvolutions: ['immunity'],
      resistances: {},
      dr: { value: 5, bypass: '-', minLevel: 12 },
      traits: ['Darkvision 60 ft.', 'Elemental Immunity']
    },
    azata: {
      id: 'azata', name: 'Azata', alignment: 'CG',
      freeEvolutions: ['weapon_training'],
      resistances: { electricity: 10 },
      dr: { value: 5, bypass: 'cold iron or evil', minLevel: 8 },
      traits: ['Darkvision 60 ft.', 'Low-Light Vision', 'Truespeech']
    },
    protean: {
      id: 'protean', name: 'Protean', alignment: 'CN',
      freeEvolutions: ['flight'],
      resistances: { acid: 10 },
      dr: { value: 5, bypass: 'lawful', minLevel: 8 },
      traits: ['Darkvision 60 ft.', 'Freedom of Movement (Lv 12)']
    }
  };

  // PF1e Hunter Animal Focus Aspects (ACG p.27)
  const HUNTER_ANIMAL_FOCUS_ASPECTS = {
    bull: { kind: 'stat', target: 'str', label: 'Bull (+STR)' },
    tiger: { kind: 'stat', target: 'dex', label: 'Tiger (+DEX)' },
    bear: { kind: 'stat', target: 'con', label: 'Bear (+CON)' },
    owl: { kind: 'skill', target: 'stealth', label: 'Owl (+Stealth)' },
    falcon: { kind: 'skill', target: 'perception', label: 'Falcon (+Perception)' },
    monkey: { kind: 'skill', target: 'climb', label: 'Monkey (+Climb)' },
    mouse: { kind: 'special', target: 'evasion', label: 'Mouse (Evasion)' },
    stag: { kind: 'speed', target: 'land', label: 'Stag (+Speed)' }
  };

  const PF1_TEAMWORK_FEAT_SET = new Set([
    'outflank', 'precise strike', 'pack flanking', 'paired opportunists',
    'escape route', 'shake it off', 'tandem trip', 'coordinated maneuvers',
    'back to back', 'lookout', 'shield wall'
  ]);

  // PF1e Spiritualist Phantom Table (OA p.76: 1-15 HD Outsider, full BAB = HD, good/bad saves, armor & Dex/Cha bonus)
  const PHANTOM_TABLE = [
    null,
    { hd: 1, bab: 1, good: 2, bad: 0, armor: 2, dexCha: 0 },
    { hd: 2, bab: 2, good: 3, bad: 0, armor: 2, dexCha: 1 },
    { hd: 3, bab: 3, good: 3, bad: 1, armor: 2, dexCha: 1 },
    { hd: 3, bab: 3, good: 3, bad: 1, armor: 4, dexCha: 1 },
    { hd: 4, bab: 4, good: 4, bad: 1, armor: 4, dexCha: 2 },
    { hd: 5, bab: 5, good: 4, bad: 1, armor: 4, dexCha: 2 },
    { hd: 6, bab: 6, good: 5, bad: 2, armor: 6, dexCha: 2 },
    { hd: 6, bab: 6, good: 5, bad: 2, armor: 6, dexCha: 3 },
    { hd: 7, bab: 7, good: 5, bad: 2, armor: 6, dexCha: 3 },
    { hd: 8, bab: 8, good: 6, bad: 2, armor: 8, dexCha: 3 },
    { hd: 9, bab: 9, good: 6, bad: 3, armor: 8, dexCha: 4 },
    { hd: 9, bab: 9, good: 6, bad: 3, armor: 8, dexCha: 4 },
    { hd: 10, bab: 10, good: 7, bad: 3, armor: 10, dexCha: 4 },
    { hd: 11, bab: 11, good: 7, bad: 3, armor: 10, dexCha: 5 },
    { hd: 12, bab: 12, good: 8, bad: 4, armor: 10, dexCha: 5 },
    { hd: 12, bab: 12, good: 8, bad: 4, armor: 12, dexCha: 5 },
    { hd: 13, bab: 13, good: 8, bad: 4, armor: 12, dexCha: 6 },
    { hd: 14, bab: 14, good: 9, bad: 4, armor: 12, dexCha: 6 },
    { hd: 15, bab: 15, good: 9, bad: 5, armor: 14, dexCha: 6 },
    { hd: 15, bab: 15, good: 9, bad: 5, armor: 14, dexCha: 7 }
  ];

  // 7 Official OA (PZO1132) Spiritualist Phantom Emotional Focuses (p.77-83)
  const PHANTOM_EMOTIONAL_FOCUS = {
    anger: { str: 2, dex: -2, goodSaves: ['fort', 'ref'] },
    dedication: { con: 2, goodSaves: ['fort', 'will'] },
    despair: { cha: 2, goodSaves: ['ref', 'will'] },
    fear: { dex: 2, goodSaves: ['ref', 'will'] },
    hatred: { dex: 2, goodSaves: ['fort', 'ref'] },
    jealousy: { con: 2, goodSaves: ['fort', 'ref'] },
    zeal: { str: 2, goodSaves: ['fort', 'ref'] }
  };

  // 3 OGL APG Eidolon Base Forms (Aquatic excluded — separate book)
  const EIDOLON_BASE_FORMS = {
    biped: {
      id: 'biped', name: 'Biped', size: 'Medium', speed: { land: 30 }, naturalArmor: 2,
      goodSaves: ['fort', 'will'], badSaves: ['ref'],
      abilities: { str: 16, dex: 12, con: 13, int: 7, wis: 10, cha: 11 },
      attacks: [{ name: 'Claws', count: 2, dice: '1d4', primary: true }],
      freeEvolutions: ['limbs_arms', 'limbs_legs', 'claws']
    },
    quadruped: {
      id: 'quadruped', name: 'Quadruped', size: 'Medium', speed: { land: 40 }, naturalArmor: 2,
      goodSaves: ['fort', 'ref'], badSaves: ['will'],
      abilities: { str: 14, dex: 14, con: 13, int: 7, wis: 10, cha: 11 },
      attacks: [{ name: 'Bite', count: 1, dice: '1d6', primary: true }],
      freeEvolutions: ['limbs_legs', 'limbs_legs', 'bite']
    },
    serpentine: {
      id: 'serpentine', name: 'Serpentine', size: 'Medium', speed: { land: 20, climb: 20 }, naturalArmor: 2,
      goodSaves: ['ref', 'will'], badSaves: ['fort'],
      abilities: { str: 12, dex: 16, con: 13, int: 7, wis: 10, cha: 11 },
      attacks: [{ name: 'Bite', count: 1, dice: '1d6', primary: true }, { name: 'Tail Slap', count: 1, dice: '1d6', primary: false }],
      freeEvolutions: ['bite', 'climb', 'reach', 'tail', 'tail_slap']
    }
  };

  // Curated APG OGL 1.0a Eidolon Evolution Catalog (1–4 pt, zero PI)
  const EIDOLON_EVOLUTIONS = [
    // 1-point evolutions
    { id: 'bite', name: 'Bite', cost: 1, repeatable: true, addsAttacks: 1, summary: 'Gain a bite attack (1d6) or upgrade existing bite to 1.5x Str.' },
    { id: 'claws', name: 'Claws', cost: 1, repeatable: true, addsAttacks: 2, requiresFreeLimb: 'any', summary: 'Gain 2 claw attacks (1d4) on a free pair of limbs.' },
    { id: 'climb', name: 'Climb', cost: 1, repeatable: true, summary: 'Gain climb speed 20 ft (+20 ft per pick).' },
    { id: 'gills', name: 'Gills', cost: 1, repeatable: false, summary: 'Breathe underwater indefinitely.' },
    { id: 'improved_damage', name: 'Improved Damage', cost: 1, repeatable: true, choiceKind: 'attack', summary: 'Increase damage die of one natural attack type by 1 step.' },
    { id: 'improved_natural_armor', name: 'Improved Natural Armor', cost: 1, repeatable: true, maxByLevel: (l) => 1 + Math.floor(l / 5), summary: '+2 natural armor bonus (max 1 + floor(level/5)).' },
    { id: 'magic_attacks', name: 'Magic Attacks', cost: 1, repeatable: false, summary: 'Natural attacks bypass DR/magic (alignment at Lv 10+).' },
    { id: 'mount', name: 'Mount', cost: 1, repeatable: false, allowedForms: ['quadruped', 'serpentine'], summary: 'Suitably shaped to serve as a combat mount.' },
    { id: 'pincers', name: 'Pincers', cost: 1, repeatable: true, addsAttacks: 2, requiresFreeLimb: 'arms', summary: 'Gain 2 pincer attacks (1d6, secondary) on a pair of arms.' },
    { id: 'pounce', name: 'Pounce', cost: 1, repeatable: false, allowedForms: ['quadruped'], summary: 'Make a full attack at the end of a charge.' },
    { id: 'pull', name: 'Pull', cost: 1, repeatable: false, summary: 'Free pull attempt on hit with a chosen natural attack.' },
    { id: 'push', name: 'Push', cost: 1, repeatable: false, summary: 'Free bull rush attempt on hit with a chosen natural attack.' },
    { id: 'reach', name: 'Reach', cost: 1, repeatable: false, summary: 'Extend reach of one natural attack by +5 ft.' },
    { id: 'resistance', name: 'Resistance', cost: 1, repeatable: true, choiceKind: 'energy', summary: 'Gain energy resistance 5 (scales at Lv 5/10).' },
    { id: 'scent', name: 'Scent', cost: 1, repeatable: false, summary: 'Detect creatures within 30 ft by scent.' },
    { id: 'skilled', name: 'Skilled', cost: 1, repeatable: true, choiceKind: 'skill', summary: '+8 racial bonus on one chosen skill.' },
    { id: 'slam', name: 'Slam', cost: 1, repeatable: true, addsAttacks: 1, requiresFreeLimb: 'arms', summary: 'Gain a slam attack (1d8, primary) on a pair of arms.' },
    { id: 'sting', name: 'Sting', cost: 1, repeatable: true, addsAttacks: 1, requiresEvo: 'tail', summary: 'Gain a sting attack (1d4, primary) on a tail.' },
    { id: 'swim', name: 'Swim', cost: 1, repeatable: true, summary: 'Gain swim speed 20 ft (+20 ft per pick).' },
    { id: 'tail', name: 'Tail', cost: 1, repeatable: true, summary: 'Grow a tail (+2 Acrobatics balance checks).' },
    { id: 'tail_slap', name: 'Tail Slap', cost: 1, repeatable: true, addsAttacks: 1, requiresEvo: 'tail', summary: 'Gain a tail slap attack (1d6, secondary) on a tail.' },
    { id: 'tentacle', name: 'Tentacle', cost: 1, repeatable: true, addsAttacks: 1, summary: 'Gain a tentacle attack (1d4, secondary).' },
    { id: 'wing_buffet', name: 'Wing Buffet', cost: 1, repeatable: false, addsAttacks: 2, requiresEvo: 'flight', summary: 'Gain 2 wing attacks (1d4, secondary) with wings.' },
    // 2-point evolutions
    { id: 'ability_increase', name: 'Ability Increase', cost: 2, repeatable: true, choiceKind: 'ability', maxPerChoiceByLevel: (l) => 1 + Math.floor(l / 6), summary: '+2 to one ability score (max 1 + floor(level/6) per ability).' },
    { id: 'energy_attacks', name: 'Energy Attacks', cost: 2, repeatable: false, minLevel: 5, choiceKind: 'energy', summary: '+1d6 energy damage on all natural attacks.' },
    { id: 'flight', name: 'Flight', cost: 2, repeatable: true, minLevel: 5, summary: 'Gain fly speed 30 ft (+20 ft per extra pick).' },
    { id: 'gore', name: 'Gore', cost: 2, repeatable: true, addsAttacks: 1, usesHead: true, summary: 'Gain a gore attack (1d6, primary) on a head.' },
    { id: 'grab', name: 'Grab', cost: 2, repeatable: false, summary: 'Free grapple attempt on hit with chosen attack.' },
    { id: 'head', name: 'Head', cost: 2, repeatable: true, summary: 'Grow an additional head (enables extra bite/gore).' },
    { id: 'immunity', name: 'Immunity', cost: 2, repeatable: true, minLevel: 7, choiceKind: 'energy', summary: 'Immunity to one energy type.' },
    { id: 'limbs_arms', name: 'Limbs (Arms)', cost: 2, repeatable: true, summary: 'Add a pair of arms (enables claws, pincers, or slam).' },
    { id: 'limbs_legs', name: 'Limbs (Legs)', cost: 2, repeatable: true, summary: 'Add a pair of legs (+10 ft land speed, enables claws).' },
    { id: 'poison', name: 'Poison', cost: 2, repeatable: false, minLevel: 7, requiresAnyEvo: ['bite', 'sting'], summary: 'Add poison (1d4 Str dmg) to bite or sting.' },
    { id: 'rake', name: 'Rake', cost: 2, repeatable: false, minLevel: 4, allowedForms: ['quadruped'], addsAttacks: 0, summary: 'Gain 2 rake attacks (1d4) while grappling (exempt from attack cap).' },
    { id: 'rend', name: 'Rend', cost: 2, repeatable: false, minLevel: 6, requiresEvo: 'claws', summary: 'Deal bonus rend damage if 2 claw attacks hit.' },
    { id: 'trample', name: 'Trample', cost: 2, repeatable: false, allowedForms: ['biped', 'quadruped'], summary: 'Full-round overrun dealing slam/base damage.' },
    { id: 'trip', name: 'Trip', cost: 2, repeatable: false, requiresEvo: 'bite', summary: 'Free trip attempt on hit with bite.' },
    // 3-point evolutions
    { id: 'blindsense', name: 'Blindsense', cost: 3, repeatable: false, minLevel: 9, summary: 'Gain blindsense 30 ft.' },
    { id: 'burrow', name: 'Burrow', cost: 3, repeatable: false, minLevel: 9, summary: 'Gain burrow speed 20 ft.' },
    { id: 'damage_reduction', name: 'Damage Reduction', cost: 3, repeatCost: 2, repeatable: true, minLevel: 9, maxByLevel: (l) => (l >= 12 ? 2 : 1), summary: 'DR 5/alignment (Lv 9+, 3 pt; DR 10/alignment at Lv 12+, +2 pt).' },
    { id: 'frightful_presence', name: 'Frightful Presence', cost: 3, repeatable: false, minLevel: 11, summary: 'Shaken aura (30 ft) when attacking or charging.' },
    { id: 'web', name: 'Web', cost: 3, repeatable: false, minLevel: 7, summary: 'Spin webs and entangle foes.' },
    // 4-point evolutions
    { id: 'blindsight', name: 'Blindsight', cost: 4, repeatable: false, minLevel: 11, requiresEvo: 'blindsense', summary: 'Upgrade blindsense to blindsight 30 ft.' },
    { id: 'breath_weapon', name: 'Breath Weapon', cost: 4, repeatable: false, minLevel: 9, choiceKind: 'energy', summary: '1d6/HD energy cone or line (1/day).' },
    { id: 'fast_healing', name: 'Fast Healing', cost: 4, repeatCost: 2, repeatable: true, minLevel: 11, maxByLevel: () => 5, summary: 'Fast healing 1 (Lv 11+, 4 pt first, +1 for 2 pt each up to 5).' },
    { id: 'large', name: 'Large', cost: 4, repeatable: false, minLevel: 8, summary: 'Size Large: +8 Str, +4 Con, -2 Dex, +2 NatArmor, +5 ft reach, +1 die step.' },
    { id: 'spell_resistance', name: 'Spell Resistance', cost: 4, repeatable: false, minLevel: 9, summary: 'Gain SR equal to 11 + Summoner level.' }
  ];
  const EIDOLON_EVO_BY_ID = Object.fromEntries(EIDOLON_EVOLUTIONS.map(e => [e.id, e]));
  const EIDOLON_FORM_BY_MONSTER_ID = {
    'cmp-eidolon-biped': 'biped',
    'cmp-eidolon-quadruped': 'quadruped',
    'cmp-eidolon-serpentine': 'serpentine'
  };
  const EIDOLON_ENERGY_CHOICES = ['Acid', 'Cold', 'Electricity', 'Fire', 'Sonic'];
  const EIDOLON_ATTACK_CHOICES = ['Bite', 'Claws', 'Gore', 'Pincers', 'Slam', 'Sting', 'Tail Slap', 'Tentacle', 'Wing Buffet'];
  const EIDOLON_SKILL_CHOICES = SKILLS.map(s => s[0]);

  function _normalizeEidolonPicks(rawEvolutions) {
    const out = [];
    if (!Array.isArray(rawEvolutions)) return out;
    rawEvolutions.forEach(item => {
      if (typeof item === 'string') {
        const id = item.trim().toLowerCase();
        if (id) out.push({ id });
      } else if (item && typeof item === 'object' && item.id) {
        const id = String(item.id).trim().toLowerCase();
        const cnt = Math.max(1, Math.floor(Number(item.count) || 1));
        const choice = item.choice ? String(item.choice).trim() : '';
        for (let i = 0; i < cnt; i++) {
          out.push(choice ? { id, choice } : { id });
        }
      }
    });
    return out;
  }

  function _countExtraEvolutionFeats(character) {
    let bonus = 0;
    if (!character || typeof character !== 'object') return 0;
    const isExtraEvo = (f) => {
      if (!f) return false;
      const fid = typeof f === 'string' ? '' : String(f.id || '').toLowerCase().trim();
      const fnm = typeof f === 'string' ? f.toLowerCase().trim() : String(f.name || '').toLowerCase().trim();
      return fid === 'feat-extra-evolution' || fnm === 'extra evolution';
    };
    const seen = Array.isArray(character.feats) ? character.feats.filter(isExtraEvo).length : 0;
    if (seen > 0) return seen;
    const prog = Array.isArray(character.levelProgression) ? character.levelProgression : [];
    for (const row of prog) {
      if (row && row.active !== false && Array.isArray(row.feats)) {
        bonus += row.feats.filter(isExtraEvo).length;
      }
    }
    return bonus;
  }

  // PU Table 1-6 Unchained Eidolon Evolution Pool (Levels 1-20)
  const UNCHAINED_EIDOLON_EVO_POOL = [
    null,
    1, 2, 3, 3, 4, 4, 6, 6, 7, 7,
    9, 9, 10, 10, 12, 12, 13, 13, 15, 15
  ];

  function _evalEidolonState(character, companionConfig, ctx = {}) {
    const cfg = companionConfig || {};
    const rawForm = String(cfg.baseForm || EIDOLON_FORM_BY_MONSTER_ID[cfg.baseMonsterId] || 'biped').toLowerCase().trim();
    const form = EIDOLON_BASE_FORMS[rawForm] || EIDOLON_BASE_FORMS.biped;
    const sumLvls = Array.isArray(character?.levelProgression)
      ? character.levelProgression.filter(r => r && r.active !== false && (String(r.classId || '').toLowerCase() === 'cls-summoner' || /\bsummoner\b/i.test(String(r.className || '')))).length
      : 0;
    const effLvl = Math.max(1, Math.min(20, Math.floor(Number(ctx.effectiveLevel ?? cfg.effectiveLevel ?? (sumLvls > 0 ? sumLvls : character?.level) ?? 1) || 1)));
    const row = EIDOLON_TABLE[effLvl];
    const subtypeKey = cfg.unchainedSubtype ? String(cfg.unchainedSubtype).toLowerCase().trim() : '';
    const subtypeDef = subtypeKey ? (UNCHAINED_EIDOLON_SUBTYPES[subtypeKey] || null) : null;
    const baseEvoPool = subtypeDef ? (UNCHAINED_EIDOLON_EVO_POOL[effLvl] || row.evoPool) : row.evoPool;
    const totalPool = baseEvoPool + _countExtraEvolutionFeats(character);
    const maxAttacks = row.maxAttacks;
    const picks = _normalizeEidolonPicks(cfg.evolutions);

    const freeCounts = {};
    form.freeEvolutions.forEach(fid => { freeCounts[fid] = (freeCounts[fid] || 0) + 1; });
    if (subtypeDef && Array.isArray(subtypeDef.freeEvolutions)) {
      subtypeDef.freeEvolutions.forEach(fid => { freeCounts[fid] = (freeCounts[fid] || 0) + 1; });
    }

    const counts = {};
    const choiceCounts = {};
    let spentPoints = 0;
    const errors = [];

    // First pass: tally costs & counts
    for (const p of picks) {
      const def = EIDOLON_EVO_BY_ID[p.id];
      if (!def) {
        errors.push({ code: 'UNKNOWN_EVOLUTION', evoId: p.id, message: `Unknown evolution: ${p.id}` });
        continue;
      }
      const prevCnt = counts[p.id] || 0;
      const cost = (prevCnt > 0 && def.repeatCost !== undefined) ? def.repeatCost : def.cost;
      spentPoints += cost;
      counts[p.id] = prevCnt + 1;
      if (p.choice) {
        const ck = `${p.id}:${String(p.choice).toLowerCase()}`;
        choiceCounts[ck] = (choiceCounts[ck] || 0) + 1;
      }
    }

    const hasEvo = (eid) => (freeCounts[eid] || 0) > 0 || (counts[eid] || 0) > 0;
    const totalArmPairs = (freeCounts.limbs_arms || 0) + (counts.limbs_arms || 0);
    const totalLegPairs = (freeCounts.limbs_legs || 0) + (counts.limbs_legs || 0);
    const freeArmsUsed = (form.id === 'biped' ? 1 : 0); // biped free claws occupy its free arms pair
    const usedArmPairsForNonClaw = (counts.pincers || 0) + (counts.slam || 0);
    const availArmsForClaw = Math.max(0, totalArmPairs - freeArmsUsed - usedArmPairsForNonClaw);
    const totalLimbPairsAvailForClaw = availArmsForClaw + totalLegPairs;
    const headCount = 1 + (counts.head || 0);
    const hasFreeBite = (freeCounts.bite || 0) > 0;
    const upgradedFreeBite = hasFreeBite && (counts.bite || 0) >= 1;
    const extraBites = hasFreeBite ? Math.max(0, (counts.bite || 0) - 1) : (counts.bite || 0);
    const totalBites = (hasFreeBite ? 1 : 0) + extraBites;
    const totalTails = (freeCounts.tail || 0) + (counts.tail || 0);
    const totalTailAttacks = (freeCounts.tail_slap || 0) + (counts.tail_slap || 0) + (counts.sting || 0);

    // Base natural attacks from form
    let totalAttacks = 0;
    form.attacks.forEach(a => { totalAttacks += Number(a.count) || 1; });

    // Validate individual rules
    const seenValidated = {};
    for (const p of picks) {
      const def = EIDOLON_EVO_BY_ID[p.id];
      if (!def) continue;
      seenValidated[p.id] = (seenValidated[p.id] || 0) + 1;
      const curIdx = seenValidated[p.id];
      if (!def.repeatable && curIdx > 1) {
        errors.push({ code: 'NOT_REPEATABLE', evoId: p.id, message: `${def.name} cannot be selected more than once.` });
      }
      if (def.minLevel && effLvl < def.minLevel) {
        errors.push({ code: 'MIN_LEVEL', evoId: p.id, message: `${def.name} requires Summoner level ${def.minLevel}.` });
      }
      if (def.allowedForms && !def.allowedForms.includes(form.id)) {
        errors.push({ code: 'INVALID_FORM', evoId: p.id, message: `${def.name} is not available for the ${form.name} base form.` });
      }
      if (def.requiresEvo && !hasEvo(def.requiresEvo)) {
        errors.push({ code: 'MISSING_PREREQ', evoId: p.id, message: `${def.name} requires ${EIDOLON_EVO_BY_ID[def.requiresEvo]?.name || def.requiresEvo}.` });
      }
      if (def.requiresAnyEvo && !def.requiresAnyEvo.some(req => hasEvo(req))) {
        errors.push({ code: 'MISSING_PREREQ', evoId: p.id, message: `${def.name} requires one of: ${def.requiresAnyEvo.join(', ')}.` });
      }
      if (def.maxByLevel && curIdx > def.maxByLevel(effLvl)) {
        errors.push({ code: 'EVOLUTION_CAP', evoId: p.id, message: `${def.name} exceeds level ${effLvl} limit (${def.maxByLevel(effLvl)}).` });
      }
      if (def.maxPerChoiceByLevel && p.choice) {
        const ck = `${p.id}:${String(p.choice).toLowerCase()}`;
        if (choiceCounts[ck] > def.maxPerChoiceByLevel(effLvl)) {
          errors.push({ code: 'EVOLUTION_CAP', evoId: p.id, message: `${def.name} (${p.choice}) exceeds limit (${def.maxPerChoiceByLevel(effLvl)}).` });
        }
      }
      if (p.id === 'bite') {
        if (!(hasFreeBite && curIdx === 1)) totalAttacks += 1;
      } else if (def.addsAttacks) {
        totalAttacks += def.addsAttacks;
      }
    }

    if (spentPoints > totalPool) {
      errors.push({ code: 'EVO_POOL_EXCEEDED', message: `Evolution pool exceeded (${spentPoints}/${totalPool} pt).` });
    }
    if (totalAttacks > maxAttacks) {
      errors.push({ code: 'MAX_ATTACKS_EXCEEDED', message: `Natural attacks exceed maximum (${totalAttacks}/${maxAttacks}).` });
    }
    if (usedArmPairsForNonClaw > Math.max(0, totalArmPairs - freeArmsUsed)) {
      errors.push({ code: 'LIMBS_REQUIRED', evoId: 'limbs_arms', message: 'Pincers and Slam each require a free pair of Arms.' });
    }
    if ((counts.claws || 0) > totalLimbPairsAvailForClaw) {
      errors.push({ code: 'LIMBS_REQUIRED', evoId: 'claws', message: 'Claws require a free pair of Limbs (Arms or Legs).' });
    }
    if (totalBites > headCount || (counts.gore || 0) > headCount) {
      errors.push({ code: 'HEAD_REQUIRED', evoId: 'head', message: 'Additional Bite or Gore attacks require an extra Head.' });
    }
    if (totalTailAttacks > totalTails) {
      errors.push({ code: 'TAIL_REQUIRED', evoId: 'tail', message: 'Each Tail Slap or Sting attack requires an available Tail evolution.' });
    }

    // Derived stats
    const isLarge = (counts.large || 0) > 0;
    const size = isLarge ? 'Large' : form.size;
    const sizeAcAtk = SIZE_AC_ATTACK_MODS[size] || 0;
    const sizeCmb = SIZE_GRAPPLE_MODS[size] || 0;
    const abilities = {
      str: form.abilities.str + row.strDex + (isLarge ? 8 : 0),
      dex: form.abilities.dex + row.strDex + (isLarge ? -2 : 0),
      con: form.abilities.con + (isLarge ? 4 : 0),
      int: form.abilities.int,
      wis: form.abilities.wis,
      cha: form.abilities.cha
    };
    picks.forEach(p => {
      if (p.id === 'ability_increase' && p.choice) {
        const ab = String(p.choice).toLowerCase();
        if (Object.prototype.hasOwnProperty.call(abilities, ab)) abilities[ab] += 2;
      }
    });
    const strMod = _core.calcAbilityMod(abilities.str);
    const dexMod = _core.calcAbilityMod(abilities.dex);
    const conMod = _core.calcAbilityMod(abilities.con);
    const wisMod = _core.calcAbilityMod(abilities.wis);

    const saves = { fort: row.badSave, ref: row.badSave, will: row.badSave };
    form.goodSaves.forEach(k => { saves[k] = row.goodSave; });
    const baseFort = saves.fort;
    const baseRef = saves.ref;
    const baseWill = saves.will;
    const totalFort = baseFort + conMod;
    const totalRef = baseRef + dexMod;
    const totalWill = baseWill + wisMod;

    const naturalArmor = form.naturalArmor + row.armorBonus + (isLarge ? 2 : 0) + ((counts.improved_natural_armor || 0) * 2);
    const acTotal = 10 + naturalArmor + dexMod + sizeAcAtk;
    const acTouch = 10 + dexMod + sizeAcAtk;
    const acFlatFooted = 10 + naturalArmor + sizeAcAtk;
    const hpMax = Math.max(row.hd, Math.floor(row.hd * 5.5) + (row.hd * conMod));
    const hpCur = (cfg.currentHp !== undefined && cfg.currentHp !== null) ? Math.max(0, Math.min(hpMax, Number(cfg.currentHp))) : hpMax;
    const cmb = row.bab + strMod + sizeCmb;
    const cmd = 10 + row.bab + strMod + dexMod + sizeCmb;
    const cmdFlatFooted = 10 + row.bab + strMod + sizeCmb;

    const speed = Object.assign({}, form.speed);
    if (counts.limbs_legs) speed.land = (speed.land || 0) + (counts.limbs_legs * 10);
    if (counts.climb) speed.climb = Math.max(speed.climb || 0, 20 * counts.climb);
    if (counts.swim) speed.swim = (speed.swim || 0) + (20 * counts.swim);
    const totalFlight = (freeCounts.flight || 0) + (counts.flight || 0);
    if (totalFlight) speed.fly = 30 + ((totalFlight - 1) * 20);
    if (counts.burrow) speed.burrow = 20;

    // Improved damage bonus per attack type
    const impDmgByType = {};
    picks.forEach(p => {
      if (p.id === 'improved_damage') {
        const key = String(p.choice || form.attacks[0]?.name || 'bite').toLowerCase();
        impDmgByType[key] = (impDmgByType[key] || 0) + 1;
      }
    });
    const energyAtkPick = picks.find(p => p.id === 'energy_attacks');
    const energyAtkSuffix = energyAtkPick ? ` + 1d6 ${energyAtkPick.choice || 'Fire'}` : '';
    const dieStep = (baseDice, atkName) => {
      const steps = (isLarge ? 1 : 0) + (impDmgByType[String(atkName || '').toLowerCase()] || 0);
      return steps > 0 ? _core.stepWeaponDamageDice(baseDice, steps) : baseDice;
    };
    const buildAtk = (name, count, baseDice, primary, force15xStr = false) => {
      const dice = dieStep(baseDice, name);
      const atkBonus = row.bab + strMod + sizeAcAtk + (primary ? 0 : -5);
      const dmgBonus = force15xStr ? Math.floor(strMod * 1.5) : (primary ? strMod : Math.floor(strMod / 2));
      return {
        name,
        count,
        dice,
        primary,
        attackBonus: atkBonus,
        damageBonus: dmgBonus,
        damageText: `${dice}${dmgBonus > 0 ? '+' + dmgBonus : (dmgBonus < 0 ? String(dmgBonus) : '')}${energyAtkSuffix}`
      };
    };

    const attacks = form.attacks.map(a => buildAtk(a.name, a.count, a.dice, a.primary, a.name === 'Bite' && upgradedFreeBite));
    if (extraBites > 0) attacks.push(buildAtk('Bite (Extra)', extraBites, '1d6', true));
    if (counts.claws > 0) attacks.push(buildAtk('Claws', counts.claws * 2, '1d4', true));
    if (counts.gore > 0) attacks.push(buildAtk('Gore', counts.gore, '1d6', true));
    if (counts.pincers > 0) attacks.push(buildAtk('Pincers', counts.pincers * 2, '1d6', false));
    if (counts.slam > 0) attacks.push(buildAtk('Slam', counts.slam, '1d8', true));
    if (counts.sting > 0) attacks.push(buildAtk('Sting', counts.sting, '1d4', true));
    if (counts.tail_slap > 0) attacks.push(buildAtk('Tail Slap', counts.tail_slap, '1d6', false));
    if (counts.tentacle > 0) attacks.push(buildAtk('Tentacle', counts.tentacle, '1d4', false));
    if (counts.wing_buffet > 0) attacks.push(buildAtk('Wing Buffet', 2, '1d4', false));
    if (counts.rake > 0) attacks.push(buildAtk('Rake (Grapple)', 2, '1d4', true));

    const special = [];
    for (let i = 1; i <= effLvl; i++) {
      EIDOLON_TABLE[i].special.forEach(s => { if (s && !special.includes(s)) special.push(s); });
    }
    const resAmt = effLvl >= 10 ? 15 : (effLvl >= 5 ? 10 : 5);
    const resistances = {};
    picks.filter(p => p.id === 'resistance').forEach(p => {
      const ek = String(p.choice || 'fire').toLowerCase().trim();
      if (ek) resistances[ek] = Math.max(resistances[ek] || 0, resAmt);
    });
    if (subtypeDef) {
      Object.entries(subtypeDef.resistances || {}).forEach(([ek, val]) => {
        resistances[ek] = Math.max(resistances[ek] || 0, val);
      });
      if (effLvl >= 12 && subtypeDef.highLevelResistances) {
        Object.entries(subtypeDef.highLevelResistances).forEach(([ek, val]) => {
          resistances[ek] = Math.max(resistances[ek] || 0, val);
        });
      }
    }
    const immunities = picks.filter(p => p.id === 'immunity').map(p => p.choice || 'Fire');
    const drVal = counts.damage_reduction ? (counts.damage_reduction >= 2 ? 10 : 5) : 0;
    const srVal = counts.spell_resistance ? (11 + effLvl) : 0;
    const fastHealingVal = counts.fast_healing ? Math.min(5, counts.fast_healing) : 0;
    const drList = drVal ? [{ value: drVal, bypass: 'alignment', source: 'Evolution' }] : [];
    if (subtypeDef && subtypeDef.dr && effLvl >= subtypeDef.dr.minLevel) {
      drList.push({ value: subtypeDef.dr.value, bypass: subtypeDef.dr.bypass, source: `${subtypeDef.name} Subtype` });
    }
    const defenses = {
      dr: drList,
      sr: srVal,
      resistances,
      immunities,
      fastHealing: fastHealingVal
    };
    const unchainedSubtype = subtypeDef ? {
      id: subtypeDef.id,
      name: subtypeDef.name,
      alignment: subtypeDef.alignment,
      freeEvolutions: subtypeDef.freeEvolutions.slice(),
      traits: subtypeDef.traits.slice()
    } : null;

    const mergeUnlocked = effLvl >= 16;
    const mergeActive = Boolean(cfg.mergeForms && mergeUnlocked);
    const mergeForms = {
      unlocked: mergeUnlocked,
      active: mergeActive,
      minLevel: 16,
      maxRoundsPerDay: mergeUnlocked ? effLvl : 0
    };

    const remainingPoints = totalPool - spentPoints;
    const catalog = EIDOLON_EVOLUTIONS.map(def => {
      const cnt = counts[def.id] || 0;
      const nextCost = (cnt > 0 && def.repeatCost !== undefined) ? def.repeatCost : def.cost;
      let canAdd = true;
      let disabledReason = '';
      if (!def.repeatable && cnt >= 1) { canAdd = false; disabledReason = 'Already selected'; }
      else if (def.minLevel && effLvl < def.minLevel) { canAdd = false; disabledReason = `Requires Lv ${def.minLevel}`; }
      else if (def.allowedForms && !def.allowedForms.includes(form.id)) { canAdd = false; disabledReason = `${def.allowedForms.join('/')} only`; }
      else if (def.requiresEvo && !hasEvo(def.requiresEvo)) { canAdd = false; disabledReason = `Requires ${EIDOLON_EVO_BY_ID[def.requiresEvo]?.name || def.requiresEvo}`; }
      else if (def.requiresAnyEvo && !def.requiresAnyEvo.some(req => hasEvo(req))) { canAdd = false; disabledReason = `Requires ${def.requiresAnyEvo.join('/')}`; }
      else if (def.maxByLevel && cnt >= def.maxByLevel(effLvl)) { canAdd = false; disabledReason = `Max ${def.maxByLevel(effLvl)} at Lv ${effLvl}`; }
      else if (remainingPoints < nextCost) { canAdd = false; disabledReason = `Need ${nextCost} pt (${remainingPoints} left)`; }
      else if (def.addsAttacks && !(def.id === 'bite' && hasFreeBite && cnt === 0) && (totalAttacks + def.addsAttacks > maxAttacks)) {
        canAdd = false;
        disabledReason = `Attack cap ${totalAttacks}/${maxAttacks}`;
      } else if (def.requiresFreeLimb === 'arms' && usedArmPairsForNonClaw >= Math.max(0, totalArmPairs - freeArmsUsed)) {
        canAdd = false;
        disabledReason = 'Requires free Limbs (Arms)';
      } else if (def.requiresFreeLimb === 'any' && (counts.claws || 0) >= totalLimbPairsAvailForClaw) {
        canAdd = false;
        disabledReason = 'Requires free Limbs pair';
      } else if (def.id === 'gore' && (counts.gore || 0) >= headCount) {
        canAdd = false;
        disabledReason = 'Requires extra Head';
      } else if (def.id === 'bite' && !(hasFreeBite && cnt === 0) && totalBites >= headCount) {
        canAdd = false;
        disabledReason = 'Requires extra Head';
      } else if ((def.id === 'tail_slap' || def.id === 'sting') && totalTailAttacks >= totalTails) {
        canAdd = false;
        disabledReason = 'Requires free Tail';
      }
      const choices = def.choiceKind === 'ability' ? ABILITIES.slice()
        : (def.choiceKind === 'energy' ? EIDOLON_ENERGY_CHOICES.slice()
          : (def.choiceKind === 'skill' ? EIDOLON_SKILL_CHOICES.slice()
            : (def.choiceKind === 'attack' ? EIDOLON_ATTACK_CHOICES.slice() : null)));
      return {
        id: def.id,
        name: def.name,
        cost: def.cost,
        nextCost,
        count: cnt,
        repeatable: Boolean(def.repeatable),
        minLevel: def.minLevel || 1,
        choiceKind: def.choiceKind || null,
        choices,
        addsAttacks: def.addsAttacks || 0,
        canAdd,
        disabledReason,
        summary: def.summary
      };
    });

    const stats = {
      type: 'eidolon',
      entityKind: 'eidolon',
      effectiveLevel: effLvl,
      baseForm: form.id,
      baseFormName: form.name,
      size,
      reach: (isLarge && form.id === 'biped') ? 10 : 5,
      speed,
      hd: row.hd,
      totalHd: row.hd,
      bab: row.bab,
      hp: { max: hpMax, current: hpCur },
      ac: { total: acTotal, touch: acTouch, flatFooted: acFlatFooted, natural: naturalArmor, dex: dexMod, size: sizeAcAtk },
      saves: { fort: totalFort, ref: totalRef, will: totalWill, baseFort, baseRef, baseWill },
      cmb,
      cmd,
      cmdFlatFooted,
      skills: row.skills,
      feats: row.feats,
      naturalArmor,
      armorBonus: row.armorBonus,
      strDexBonus: row.strDex,
      abilities,
      evolutionPool: totalPool,
      spentPoints,
      remainingPoints,
      totalAttacks,
      maxAttacks,
      evolutions: picks,
      attacks,
      freeEvolutions: form.freeEvolutions.concat(subtypeDef && Array.isArray(subtypeDef.freeEvolutions) ? subtypeDef.freeEvolutions : []),
      defenses,
      mergeForms,
      special,
      unchainedSubtype
    };

    return {
      valid: errors.length === 0,
      errors,
      baseForm: form.id,
      baseFormName: form.name,
      effectiveLevel: effLvl,
      totalPool,
      spentPoints,
      remainingPoints,
      totalAttacks,
      maxAttacks,
      mergeForms,
      unchainedSubtype,
      catalog,
      stats
    };
  }

  // APG Table 2-1 Alchemist Extracts per Day (Levels 1-20, spell levels 1-6)
  const ALCHEMIST_EXTRACTS_TABLE = [
    null,
    [0, 1], [0, 2], [0, 3], [0, 3, 1], [0, 4, 2],
    [0, 4, 3], [0, 4, 3, 1], [0, 4, 4, 2], [0, 5, 4, 3], [0, 5, 4, 3, 1],
    [0, 5, 4, 4, 2], [0, 5, 5, 4, 3], [0, 5, 5, 4, 3, 1], [0, 5, 5, 4, 4, 2], [0, 5, 5, 5, 4, 3],
    [0, 5, 5, 5, 4, 3, 1], [0, 5, 5, 5, 4, 4, 2], [0, 5, 5, 5, 5, 4, 3], [0, 5, 5, 5, 5, 5, 4], [0, 5, 5, 5, 5, 5, 5]
  ];

  // ACG Table 1-2 Arcanist Spells per Day (Levels 1-20, spell levels 1-9)
  const ARCANIST_SPELLS_PER_DAY = [
    null,
    [0, 2], [0, 3], [0, 4], [0, 4, 2], [0, 4, 3],
    [0, 4, 4, 2], [0, 4, 4, 3], [0, 4, 4, 4, 2], [0, 4, 4, 4, 3], [0, 4, 4, 4, 4, 2],
    [0, 4, 4, 4, 4, 3], [0, 4, 4, 4, 4, 4, 2], [0, 4, 4, 4, 4, 4, 3], [0, 4, 4, 4, 4, 4, 4, 2], [0, 4, 4, 4, 4, 4, 4, 3],
    [0, 4, 4, 4, 4, 4, 4, 4, 2], [0, 4, 4, 4, 4, 4, 4, 4, 3], [0, 4, 4, 4, 4, 4, 4, 4, 4, 2], [0, 4, 4, 4, 4, 4, 4, 4, 4, 3], [0, 4, 4, 4, 4, 4, 4, 4, 4, 4]
  ];
  const ARCANIST_SPELLS_PREPARED = [
    null,
    [4, 2], [5, 2], [5, 3], [6, 3, 1], [6, 4, 2],
    [7, 4, 2, 1], [7, 5, 3, 2], [8, 5, 3, 2, 1], [8, 5, 4, 3, 2], [9, 5, 4, 3, 2, 1],
    [9, 5, 5, 4, 3, 2], [9, 5, 5, 4, 3, 2, 1], [9, 5, 5, 4, 4, 3, 2], [9, 5, 5, 4, 4, 3, 2, 1], [9, 5, 5, 4, 4, 4, 3, 2],
    [9, 5, 5, 4, 4, 4, 3, 2, 1], [9, 5, 5, 4, 4, 4, 3, 3, 2], [9, 5, 5, 4, 4, 4, 3, 3, 2, 1], [9, 5, 5, 4, 4, 4, 3, 3, 3, 2], [9, 5, 5, 4, 4, 4, 3, 3, 3, 3]
  ];

  // PF1e Polymorph Size Adjustment Tables (CRB p.211-213)
  const POLYMORPH_TABLES = {
    beast_shape: {
      1: {
        Small:  { dex: 2, natArmor: 1 },
        Medium: { str: 2, natArmor: 2 }
      },
      2: {
        Tiny:   { dex: 4, str: -2, natArmor: 1 },
        Small:  { dex: 2, natArmor: 1 },
        Medium: { str: 2, natArmor: 2 },
        Large:  { str: 4, dex: -2, natArmor: 4 }
      },
      3: {
        Diminutive: { dex: 6, str: -4, natArmor: 1 },
        Tiny:   { dex: 4, str: -2, natArmor: 1 },
        Small:  { dex: 2, natArmor: 1 },
        Medium: { str: 2, natArmor: 2 },
        Large:  { str: 4, dex: -2, natArmor: 4 },
        Huge:   { str: 6, dex: -4, natArmor: 6 }
      },
      4: {
        Diminutive: { dex: 6, str: -4, natArmor: 1 },
        Tiny:   { dex: 4, str: -2, natArmor: 1 },
        Small:  { dex: 2, natArmor: 1 },
        Medium: { str: 2, natArmor: 2 },
        Large:  { str: 4, dex: -2, natArmor: 4 },
        Huge:   { str: 6, dex: -4, natArmor: 6 }
      }
    },
    elemental_body: {
      1: {
        air:   { Small:  { dex: 2, natArmor: 2 } },
        earth: { Small:  { str: 2, natArmor: 4 } },
        fire:  { Small:  { dex: 2, natArmor: 2 } },
        water: { Small:  { con: 2, natArmor: 4 } }
      },
      2: {
        air:   { Medium: { dex: 4, natArmor: 3 } },
        earth: { Medium: { str: 4, natArmor: 5 } },
        fire:  { Medium: { dex: 4, natArmor: 3 } },
        water: { Medium: { con: 4, natArmor: 5 } }
      },
      3: {
        air:   { Large:  { str: 2, dex: 4, natArmor: 4 } },
        earth: { Large:  { str: 6, dex: -2, con: 2, natArmor: 6 } },
        fire:  { Large:  { dex: 4, con: 2, natArmor: 4 } },
        water: { Large:  { str: 2, dex: -2, con: 6, natArmor: 6 } }
      },
      4: {
        air:   { Huge:   { str: 4, dex: 6, natArmor: 4 } },
        earth: { Huge:   { str: 8, dex: -2, con: 4, natArmor: 6 } },
        fire:  { Huge:   { dex: 6, con: 4, natArmor: 4 } },
        water: { Huge:   { str: 4, dex: -2, con: 8, natArmor: 6 } }
      }
    },
    plant_shape: {
      1: {
        Small:  { con: 2, natArmor: 2 },
        Medium: { str: 2, con: 2, natArmor: 2, bonusTypes: { con: 'Enhancement' } }
      },
      2: {
        Small:  { con: 2, natArmor: 2 },
        Medium: { str: 2, con: 2, natArmor: 2, bonusTypes: { con: 'Enhancement' } },
        Large:  { str: 4, con: 2, natArmor: 4 }
      },
      3: {
        Small:  { con: 2, natArmor: 2 },
        Medium: { str: 2, con: 2, natArmor: 2, bonusTypes: { con: 'Enhancement' } },
        Large:  { str: 4, con: 2, natArmor: 4 },
        Huge:   { str: 8, con: 4, dex: -2, natArmor: 6 }
      }
    }
  };

  function _collectClassLevels(character) {
    const out = Object.create(null);
    const prog = Array.isArray(character?.levelProgression)
      ? character.levelProgression.filter(r => r && !r.isPlanned && r.active !== false)
      : [];
    if (prog.length > 0) {
      prog.forEach(r => {
        const nm = String(r.className || r.class || '').toLowerCase().trim();
        if (!nm) return;
        out[nm] = (out[nm] || 0) + 1;
      });
    } else if (character?.classLevels && typeof character.classLevels === 'object' && !Array.isArray(character.classLevels)) {
      Object.entries(character.classLevels).forEach(([k, v]) => {
        const nm = String(k || '').toLowerCase().trim();
        const lv = Math.max(0, Math.floor(Number(v) || 0));
        if (nm && lv > 0) out[nm] = lv;
      });
    } else {
      const rawStr = String(character?.classes || character?.class || '').trim();
      if (rawStr) {
        rawStr.split('/').forEach(part => {
          const m = part.trim().match(/^(.+?)\s+(\d+)$/);
          if (m) out[m[1].toLowerCase().trim()] = Math.max(1, Number(m[2]) || 1);
          else if (part.trim()) out[part.toLowerCase().trim()] = Math.max(1, Number(character?.level) || 1);
        });
      }
    }
    return out;
  }

  function _getFeatNameList(doc) {
    const out = [];
    const pushF = (f) => {
      if (!f) return;
      if (typeof f === 'string') {
        const clean = f.replace(/^[^A-Za-z0-9]+(\[.*?\])?\s*/, '').trim();
        out.push({ id: '', name: clean.toLowerCase(), displayName: clean, category: '', caps: [] });
      } else if (typeof f === 'object') {
        const disp = String(f.name || f.featName || '').replace(/^[^A-Za-z0-9]+(\[.*?\])?\s*/, '').trim();
        out.push({
          id: String(f.id || '').toLowerCase().trim(),
          name: disp.toLowerCase(),
          displayName: disp,
          category: String(f.category || f.type || '').trim(),
          caps: Array.isArray(f.grantedCapabilities) ? f.grantedCapabilities : []
        });
      }
    };
    if (Array.isArray(doc?.feats)) doc.feats.forEach(pushF);
    if (Array.isArray(doc?.levelProgression)) {
      doc.levelProgression.forEach(r => { if (r && r.active !== false && Array.isArray(r.feats)) r.feats.forEach(pushF); });
    }
    return out;
  }

  const PF1Ruleset = {
    id: 'pf1',
    name: 'PF1e (OGL 1.0a)',
    abilities: ABILITIES,
    skills: SKILLS,
    skillModel: SKILL_MODEL,
    bonusTypes: BONUS_TYPES,
    stackingBonusTypes: ['dodge', 'circumstance', 'racial', 'untyped'],
    consolidatedSkillBonusMode: 'none',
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
    calcMaxSkillRanks(level, _isClassSkill) {
      return Math.max(1, Number(level) || 1);
    },
    calcSkillPointCost(_isClassSkill, _opts = null) {
      return 1;
    },
    calcLevelSkillPoints(baseSkill, intMod, racialSkillBonus = 0, _isFirstLevel = false) {
      return Math.max(1, (Number(baseSkill) || 2) + (Number(intMod) || 0)) + (Number(racialSkillBonus) || 0);
    },
    defaultFeatMode: 'Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)',
    drawbackRules: { kind: 'drawback', maxCount: 1, grantsBonusFeat: false, extraTraitSlots: 1 },
    skillTrickRules: { enabled: false, pointCost: 0 },
    isGeneralFeatLevel(level) {
      const l = Math.max(1, Math.floor(Number(level) || 1));
      return l % 2 === 1;
    },
    calcDefensiveCastingDc(spellLevel) {
      return 15 + (2 * Math.max(0, Number(spellLevel) || 0));
    },
    resolveFlurryProfile(_character, monkLevel) {
      const lvl = Math.max(1, Math.floor(Number(monkLevel) || 1));
      const baseBab = Math.floor(lvl * 0.75);
      return {
        penalty: -2,
        extraAttacks: 1 + Math.floor(lvl / 8) + Math.floor(lvl / 15),
        stepPenalty: 5,
        babDelta: Math.max(0, lvl - baseBab)
      };
    },
    // PF1e CRB p.206: Concentration check = 1d20 + Caster Level + Casting Ability Mod + misc/V3 bonus (NO skill ranks)
    calcConcentrationBonus(character, ctx = {}) {
      const sc = character?.spellcasting || {};
      const cl = Number.isFinite(Number(ctx.cl))
        ? Number(ctx.cl)
        : Math.max(0, Number(sc.cl ?? character?.casterLevel ?? character?.level) || 0);
      let castAbiMod = 0;
      if (ctx.castingAbilityMod !== undefined && Number.isFinite(Number(ctx.castingAbilityMod))) {
        castAbiMod = Number(ctx.castingAbilityMod);
      } else {
        const abKey = String(ctx.castingAbility || sc.ability || 'int').toLowerCase().slice(0, 3);
        const abVal = character?.abilities?.[abKey];
        castAbiMod = _core.calcAbilityMod(abVal !== undefined ? abVal : 10);
      }
      const concBonus = Number(ctx.concBonus ?? character?.legoEvaluation?.concentrationBonus ?? character?.concentrationBonus ?? 0) || 0;
      // OA RAW: Thought component spells carry an effective +10 DC (modeled as -10 check penalty) unless centered as a move action.
      const thoughtPenalty = (ctx.isThoughtSpell && !ctx.centeredSelf) ? -10 : 0;
      return cl + castAbiMod + concBonus + thoughtPenalty;
    },
    // PF1e CRB p.90 / p.184 / p.187: Acrobatics 3+ ranks upgrades Fighting Defensively (+2 -> +3) and Total Defense (+4 -> +6)
    resolveDefensiveStanceBonus(character) {
      const rawSkills = character && character.skills;
      const skillList = Array.isArray(rawSkills) ? rawSkills : Object.values(rawSkills || {});
      const acrobatics = skillList.find(s => s && String(s.name || s.key || '').toLowerCase() === 'acrobatics');
      const ranks = acrobatics ? (Number(acrobatics.ranks ?? acrobatics.rank) || 0) : 0;
      const qualified = ranks >= 3;
      return {
        fightingDefensivelyDodge: qualified ? 3 : 2,
        totalDefenseDodge: qualified ? 6 : 4,
        skillName: 'Acrobatics',
        threshold: 3,
        ranks,
        qualified
      };
    },
    // PF1e CRB p.189: Dead when current HP <= -Constitution score
    getDeathHpThreshold(opts = {}) {
      const con = Number(opts && opts.conScore);
      return -Math.max(1, Number.isFinite(con) ? con : 10);
    },
    durationToRounds: _core.durationToRounds,
    formatRoundsDuration: _core.formatRoundsDuration,
    // PF1e: Extend doubles duration; Persistent does NOT alter duration
    applyMetamagicToDuration(durationRounds, durationText, metamagicList) {
      const list = Array.isArray(metamagicList) ? metamagicList : [];
      if (list.length === 0) return { durationRounds, durationText };
      const keys = list.map((m) => String((typeof m === 'string' ? m : (m && (m.transform || m.featId || m.id || m.name))) || '').toLowerCase());
      const hasExtend = keys.some((k) => k.includes('extend'));
      const rawLower = String(durationText || '').toLowerCase();
      if (/instantaneous|permanent|concentration/.test(rawLower)) {
        return { durationRounds, durationText };
      }
      if (hasExtend && Number.isFinite(Number(durationRounds)) && Number(durationRounds) > 0) {
        const doubled = Math.floor(Number(durationRounds) * 2);
        return { durationRounds: doubled, durationText: PF1Ruleset.formatRoundsDuration(doubled) };
      }
      return { durationRounds, durationText };
    },
    getEffectiveHealCap(_doc, maxHp) {
      return Math.max(1, Number(maxHp) || 1);
    },
    spellMatrixTiers: null,
    isSpellMatrixEligible: null,
    contingencyRules: {
      maxActiveSpellContingency: 1,
      psionicsMagicTransparency: false,
      maxCompanionSpellLevel(cl) {
        return Math.min(6, Math.floor(Math.max(1, Number(cl) || 1) / 3));
      },
      maxCraftedContingentSpells() {
        return 0;
      }
    },
    calcIterativeBab: _core.calcIterativeBab,
    calcGrapple(bab, abiMod, sizeMod, misc) {
      return (Number(bab) || 0) + (Number(abiMod) || 0) + (Number(sizeMod) || 0) + (Number(misc) || 0);
    },
    calcBaseSave: _core.calcBaseSave,
    epic: {
      threshold: 999,
      thresholdBasis: 'none'
    },
    calcEpicBonuses() {
      return { epicBab: 0, epicSave: 0 };
    },
    stepWeaponDamageDice: _core.stepWeaponDamageDice,
    // PF1e CRB Table 3-10 Monk Unarmed Strike Damage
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
      return (tables[sz] || tables.medium)[tier] || '1d6';
    },
    resolveEnergyHealingEffect: _core.resolveEnergyHealingEffect,
    resolveEffectiveSizeScope: _core.resolveEffectiveSizeScope,
    resolveWeaponDamageDieSteps: _core.resolveWeaponDamageDieSteps,
    // PF1e auto-scaled tactical toggle limits (PA CRB p.131, DA CRB p.121, CE CRB p.119)
    getTacticalLimits(doc) {
      const bab = Math.max(0, Math.floor(Number(doc && doc.bab) || 0));
      const step = bab >= 1 ? (1 + Math.floor(bab / 4)) : 0;
      const feats = _getFeatNameList(doc);
      const hasPowerAttack = feats.some(f => f.id === 'feat-power-attack' || f.name === 'power attack' || f.caps.includes('powerAttack'));
      const hasDeadlyAim = feats.some(f => f.id === 'feat-deadly-aim' || f.name === 'deadly aim' || f.caps.includes('deadlyAim'));
      const hasCombatExpertise = feats.some(f => f.id === 'feat-combat-expertise' || f.name === 'combat expertise' || f.caps.includes('combatExpertise'));
      return {
        bab,
        mode: 'toggle',
        step,
        hasPowerAttack,
        hasDeadlyAim,
        hasCombatExpertise,
        powerAttackMax: hasPowerAttack ? step : 0,
        deadlyAimMax: hasDeadlyAim ? step : 0,
        combatExpertiseMax: hasCombatExpertise ? step : 0
      };
    },
    resolveTacticalCombat(doc, derived = {}) {
      const bab = Math.max(0, Math.floor(Number(derived.bab ?? (doc && doc.bab) ?? 0) || 0));
      const step = bab >= 1 ? (1 + Math.floor(bab / 4)) : 0;
      const tac = Object.assign({}, (doc && doc.tactical) || {}, derived.tactical || {});
      const paActive = Boolean(tac.powerAttackActive || Number(tac.powerAttack) > 0) && step > 0;
      const daActive = Boolean(tac.deadlyAimActive || Number(tac.deadlyAim) > 0) && step > 0;
      const ceActive = Boolean(tac.combatExpertiseActive || Number(tac.combatExpertise) > 0) && step > 0;
      const charge = Boolean(tac.charge || tac.charging);
      return {
        mode: 'toggle',
        bab,
        step,
        paActive,
        paAmount: paActive ? step : 0,
        paAttackPenalty: paActive ? step : 0,
        paAcPenalty: 0,
        paDamageForGrip(grip, isLight, isNatural, isPrimaryNatural) {
          if (!paActive) return 0;
          if (isNatural && isPrimaryNatural === false) return step;
          if (grip === '2-Hand' && !isLight) return step * 3;
          if (grip === 'Off-Hand') return step;
          return step * 2;
        },
        daActive,
        daAttackPenalty: daActive ? step : 0,
        daDamageBonus: daActive ? (step * 2) : 0,
        ceActive,
        ceAttackPenalty: ceActive ? step : 0,
        ceDodgeBonus: ceActive ? step : 0,
        charge,
        chargeAcPenalty: charge ? 2 : 0,
        heedlessChargeAvailable: false,
        heedlessChargeMinPa: 0,
        heedlessChargeEligible: false,
        heedlessChargeActive: false
      };
    },
    resolveArcaneSpellFailure(asfSources, casterProfiles, otherAsf = 0) {
      const ARMOR_RANK = { none: 0, light: 1, medium: 2, heavy: 3 };
      const SHIELD_RANK = { none: 0, buckler: 1, light: 2, heavy: 3, tower: 4 };
      const sources = Array.isArray(asfSources) ? asfSources : [];
      const profiles = Array.isArray(casterProfiles) ? casterProfiles : [];
      const other = Math.max(0, Math.floor(Number(otherAsf) || 0));
      const rawArmor = sources.reduce((sum, s) => sum + Math.max(0, Number(s && s.asf) || 0), 0);
      const normRank = (v, map, maxR) => {
        if (v === true) return maxR;
        const k = String(v || 'none').toLowerCase().trim();
        return k === 'all' ? maxR : (map[k] !== undefined ? map[k] : 0);
      };
      const byClassId = {};
      let primaryResult = null;
      profiles.forEach((p) => {
        if (!p || !p.classId) return;
        const trad = String(p.tradition || '').toLowerCase();
        const exemptAll = trad === 'divine' || trad === 'alchemy' || trad === 'psychic';
        const maxArmorRank = exemptAll ? 3 : normRank(p.ignoreAsf, ARMOR_RANK, 3);
        const maxShieldRank = exemptAll ? 4 : normRank(p.ignoreShieldAsf, SHIELD_RANK, 4);
        let classArmorAsf = 0;
        sources.forEach((src) => {
          const val = Math.max(0, Number(src && src.asf) || 0);
          if (val <= 0) return;
          if (src.kind === 'shield') {
            if ((SHIELD_RANK[String(src.effectiveCategory || 'heavy').toLowerCase()] || 3) > maxShieldRank) classArmorAsf += val;
          } else {
            if ((ARMOR_RANK[String(src.effectiveCategory || 'light').toLowerCase()] || 1) > maxArmorRank) classArmorAsf += val;
          }
        });
        const entry = {
          classId: p.classId,
          className: p.className || p.classId,
          tradition: p.tradition || 'arcane',
          armor: classArmorAsf,
          other: exemptAll ? 0 : other,
          total: exemptAll ? 0 : Math.min(100, classArmorAsf + other)
        };
        byClassId[p.classId] = entry;
        if (!primaryResult && !exemptAll) primaryResult = entry;
        if (p.isPrimary && !exemptAll) primaryResult = entry;
      });
      const exemptAllOnly = profiles.length > 0 && profiles.every((p) => {
        const trad = String((p && p.tradition) || '').toLowerCase();
        return trad === 'divine' || trad === 'alchemy' || trad === 'psychic';
      });
      const aggArmor = primaryResult ? primaryResult.armor : (exemptAllOnly ? 0 : rawArmor);
      const aggOther = primaryResult ? primaryResult.other : (exemptAllOnly ? 0 : other);
      return { armor: aggArmor, other: aggOther, total: Math.min(100, aggArmor + aggOther), rawArmor, byClassId, sources };
    },

    // Exact 14 PF1e CRB body slots (renders 7x7+2 in .calm-slots-2col)
    bodySlots: ['Head', 'Headband', 'Eyes', 'Neck', 'Shoulders', 'Body', 'Chest', 'Belt', 'Wrists', 'Hands', 'Feet', 'Armor', 'Ring 1', 'Ring 2'],

    spellcastingRules: {
      unlimitedCantrips: true,
      oppositionSchoolSlotCost: 2,
      prohibitOppositionCast: false,
      channelEnergy: true
    },
    favoredClassRules: {
      enabled: true,
      hpPerLevel: 1,
      skillPerLevel: 1,
      defaultCount: 1
    },
    traitRules: {
      enabled: true,
      maxDefault: 2,
      stackingBonusType: 'trait',
      uniqueCategories: true
    },

    // PF1e CRB p.198-201 Combat Maneuver Bonus (CMB) & Defense (CMD)
    resolveCombatManeuvers(character, ctx = {}) {
      const bab = Number(ctx.bab ?? character?.effectiveBab ?? character?.bab ?? 0) || 0;
      const strMod = Number.isFinite(Number(ctx.strMod)) ? Number(ctx.strMod) : _core.calcAbilityMod(character?.abilities?.str ?? 10);
      const dexMod = Number.isFinite(Number(ctx.dexMod)) ? Number(ctx.dexMod) : _core.calcAbilityMod(character?.abilities?.dex ?? 10);
      const rawSize = String(ctx.sizeKey || character?.size || 'Medium').trim();
      const sizeKey = Object.keys(SIZE_GRAPPLE_MODS).find(k => k.toLowerCase() === rawSize.toLowerCase()) || 'Medium';
      const sizeMod = Number.isFinite(Number(ctx.sizeMod)) ? Number(ctx.sizeMod) : (SIZE_GRAPPLE_MODS[sizeKey] || 0);
      const isTinyOrSmaller = ['Fine', 'Diminutive', 'Tiny'].includes(sizeKey);
      const hasAgile = Boolean(ctx.agileManeuvers || character?.ruleFlags?.agileManeuvers);
      const cmbAbiMod = Number.isFinite(Number(ctx.cmbAbiModOverride))
        ? Number(ctx.cmbAbiModOverride)
        : ((isTinyOrSmaller || hasAgile) ? dexMod : strMod);
      const cmbAbiLabel = Number.isFinite(Number(ctx.cmbAbiModOverride))
        ? String(ctx.cmbAbiLabel || 'Custom')
        : ((isTinyOrSmaller || hasAgile) ? 'DEX' : 'STR');

      const ac = ctx.acBonuses || character?.acBreakdown || {};
      const miscSources = Array.isArray(ac?.sources?.misc) ? ac.sources.misc : [];
      const extractMiscAcType = (typeKey, stacks) => {
        if (ac[typeKey] !== undefined && ac[typeKey] !== null) return Number(ac[typeKey]) || 0;
        let posMax = 0;
        let posSum = 0;
        let negSum = 0;
        for (let i = 0; i < miscSources.length; i++) {
          const s = miscSources[i];
          if (!s || String(s.type || '').trim().toLowerCase() !== typeKey) continue;
          const v = Number(s.val ?? s.value) || 0;
          if (v > 0) {
            if (stacks) posSum += v;
            else if (v > posMax) posMax = v;
          } else if (v < 0) {
            negSum += v;
          }
        }
        return (stacks ? posSum : posMax) + negSum;
      };
      const deflection = Math.max(0, Number(ac.deflection) || 0);
      const dodge = Math.max(0, Number(ac.dodge) || 0);
      const insight = extractMiscAcType('insight', false);
      const luck = extractMiscAcType('luck', false);
      const morale = extractMiscAcType('morale', false);
      const profane = extractMiscAcType('profane', false);
      const sacred = extractMiscAcType('sacred', false);
      const circumstance = extractMiscAcType('circumstance', true);
      const acTypedCarryover = deflection + insight + luck + morale + profane + sacred + circumstance;

      const mo = ctx.maneuverOffense || character?.legoEvaluation?.maneuverOffense || {};
      const md = ctx.maneuverDefense || character?.legoEvaluation?.maneuverDefense || {};
      const cmbMisc = Number(ctx.cmbMisc ?? mo.all ?? 0) || 0;
      const cmdMisc = Number(ctx.cmdMisc ?? md.all ?? 0) || 0;
      const cmdFfMisc = Number(ctx.cmdFlatFootedMisc ?? md.flatFooted ?? 0) || 0;
      const stability = Number(ctx.stability ?? md.stability ?? 0) || 0;
      const isGrounded = ctx.grounded !== false;
      const cmdAbiMod = Number.isFinite(Number(ctx.cmdAbiModOverride)) ? Number(ctx.cmdAbiModOverride) : strMod;
      const cmdAbiLabel = Number.isFinite(Number(ctx.cmdAbiModOverride)) ? String(ctx.cmdAbiLabel || 'Custom') : 'STR';

      const cmb = bab + cmbAbiMod + sizeMod + cmbMisc;
      const cmd = 10 + bab + cmdAbiMod + dexMod + sizeMod + acTypedCarryover + dodge + cmdMisc;
      const cmdFlatFooted = 10 + bab + cmdAbiMod + Math.min(0, dexMod) + sizeMod + acTypedCarryover + cmdMisc + cmdFfMisc;

      const cmbByManeuver = {};
      const cmdByManeuver = {};
      MANEUVER_KEYS.forEach((m) => {
        const mOff = Number(mo[m]) || 0;
        const mDef = Number(md[m]) || 0;
        const stabAdd = (isGrounded && (m === 'bullRush' || m === 'trip')) ? stability : 0;
        cmbByManeuver[m] = cmb + mOff;
        cmdByManeuver[m] = cmd + mDef + stabAdd;
      });

      return {
        cmb,
        cmd,
        cmdFlatFooted,
        sizeKey,
        sizeMod,
        cmbAbiLabel,
        cmbAbiMod,
        cmdAbiLabel,
        cmdAbiMod,
        stability,
        acCarryover: acTypedCarryover + dodge,
        cmbByManeuver,
        cmdByManeuver
      };
    },

    // PF1e Polymorph / Wild Shape (CRB p.211-213: size bonuses, NO physical score overwrite, continuous items active)
    resolveFormTransformation(character, activeForm, baseMonster) {
      if (!activeForm || activeForm.active === false) return { active: false };
      const rawKind = String(activeForm.spellKind || activeForm.kind || 'wild_shape').toLowerCase().trim();
      const mBlock = (baseMonster && baseMonster.monster && typeof baseMonster.monster === 'object') ? baseMonster.monster : (baseMonster || {});
      const rawType = String(mBlock.creatureType || baseMonster?.category || activeForm.creatureType || 'Animal').toLowerCase();
      const targetSizeRaw = String(activeForm.size || mBlock.size || baseMonster?.size || 'Medium').trim();
      const targetSize = CREATURE_SIZES.find(s => s.toLowerCase() === targetSizeRaw.toLowerCase()) || 'Medium';

      let spellKind = rawKind;
      let tier = Math.max(1, Math.min(4, Math.floor(Number(activeForm.tier) || 1)));
      if (rawKind === 'wild_shape') {
        const clsLvls = _collectClassLevels(character);
        const hasWildFlag = Boolean(character?.ruleFlags?.wildShape || character?.ruleFlags?.['wild-shape']);
        const druidLvl = Number(clsLvls.druid) > 0
          ? Number(clsLvls.druid)
          : (hasWildFlag ? (Number(character?.level) || 0) : 0);
        if (druidLvl < 4) {
          return { active: false, rejectedReason: 'Wild Shape requires Druid level 4+.' };
        }
        if (rawType.includes('elemental')) {
          if (druidLvl < 6) {
            return { active: false, rejectedReason: 'Elemental Wild Shape requires Druid level 6+.' };
          }
          spellKind = 'elemental_body';
          tier = druidLvl >= 12 ? 4 : (druidLvl >= 10 ? 3 : (druidLvl >= 8 ? 2 : 1));
        } else if (rawType.includes('plant')) {
          if (druidLvl < 8) {
            return { active: false, rejectedReason: 'Plant Wild Shape requires Druid level 8+.' };
          }
          spellKind = 'plant_shape';
          tier = druidLvl >= 12 ? 3 : (druidLvl >= 10 ? 2 : 1);
        } else {
          spellKind = 'beast_shape';
          tier = druidLvl >= 12 ? 4 : (druidLvl >= 8 ? 3 : (druidLvl >= 6 ? 2 : 1));
        }
      }

      const tbl = POLYMORPH_TABLES[spellKind] || POLYMORPH_TABLES.beast_shape;
      let tierTbl = tbl[tier] || tbl[Math.max(...Object.keys(tbl).map(Number))];
      let element = null;
      if (spellKind === 'elemental_body') {
        const elHint = String(activeForm.element || activeForm.subtype || activeForm.subType || mBlock.subtype || baseMonster?.subtype || activeForm.name || rawType || '').toLowerCase();
        element = elHint.includes('earth') ? 'earth' : (elHint.includes('fire') ? 'fire' : (elHint.includes('water') ? 'water' : 'air'));
        tierTbl = tierTbl[element] || tierTbl.air;
      }
      const row = tierTbl[targetSize] || tierTbl.Medium || tierTbl.Small || tierTbl.Large || tierTbl.Huge || { natArmor: 1 };
      const abilityAdjustments = {
        str: Number(row.str) || 0,
        dex: Number(row.dex) || 0,
        con: Number(row.con) || 0
      };
      const abilityBonusTypes = row.bonusTypes ? Object.assign({}, row.bonusTypes) : {};
      const naturalArmorBonus = Number(row.natArmor) || 0;
      const formMovement = Object.assign({}, mBlock.speed || baseMonster?.speed || activeForm.speed || {});
      const isHumanoidShaped = /\bhumanoid\b/.test(rawType) || ['alter_self', 'giant_form', 'monstrous_physique', 'fey_form'].includes(spellKind);

      return {
        active: true,
        mode: 'polymorph_bonus',
        kind: rawKind,
        spellKind,
        ...(element ? { element } : {}),
        tier,
        targetSize,
        baseMonsterId: String(activeForm.baseMonsterId || ''),
        name: String(activeForm.name || baseMonster?.name || 'Polymorphed Form'),
        creatureType: String(mBlock.creatureType || baseMonster?.category || 'Animal'),
        abilityAdjustments,
        abilityBonusTypes,
        naturalArmorBonus,
        movement: formMovement,
        senses: mBlock.senses || baseMonster?.senses || [],
        naturalAttacks: Array.isArray(mBlock.attacks) ? mBlock.attacks : [],
        meldRule: 'pf1_polymorph',
        gearMelds: !isHumanoidShaped,
        meldedSlots: isHumanoidShaped ? [] : ['armor', 'mainHand', 'offHand'],
        chassis: {
          size: targetSize,
          baseNaturalArmor: naturalArmorBonus,
          naturalArmor: naturalArmorBonus,
          speeds: formMovement
        }
      };
    },

    // PF1e CRB p.40 Cleric Channel Energy, p.63 Paladin Channel Positive & APG p.119 Antipaladin Channel Negative
    resolveChannelEnergy(character, ctx = {}) {
      const cls = _collectClassLevels(character);
      const clericLvl = Number(cls.cleric) || 0;
      const paladinLvl = Number(cls.paladin) || 0;
      const antipaladinLvl = Number(cls.antipaladin) || 0;
      if (clericLvl < 1 && paladinLvl < 4 && antipaladinLvl < 4) return null;

      const chaMod = Number.isFinite(Number(ctx.chaMod)) ? Number(ctx.chaMod) : _core.calcAbilityMod(character?.abilities?.cha ?? 10);
      const feats = _getFeatNameList(character);
      const extraChannelCount = feats.filter(f => f.id === 'feat-extra-channel' || f.name === 'extra channel').length;
      const extraUses = (Number(ctx.extraUses) || 0) + (extraChannelCount * 2);
      const dcBonus = Number(ctx.dcBonus) || 0;

      const align = String(character?.alignment || 'NG').toUpperCase().trim();
      const defaultEnergy = (/\bEVIL\b/.test(align) || align === 'NE' || align === 'LE' || align === 'CE' || align === 'E') ? 'negative' : 'positive';
      const energyType = String(character?.channelEnergyType || ctx.energyType || defaultEnergy).toLowerCase() === 'negative' ? 'negative' : 'positive';

      if (clericLvl >= 1) {
        const diceCount = Math.ceil(clericLvl / 2);
        return {
          active: true,
          source: 'Cleric',
          effectiveLevel: clericLvl,
          energyType,
          diceCount,
          diceFormula: `${diceCount}d6`,
          maxUses: Math.max(1, 3 + chaMod + extraUses),
          usesLayOnHands: false,
          layOnHandsCost: 0,
          dc: 10 + Math.floor(clericLvl / 2) + chaMod + dcBonus,
          radiusFt: 30
        };
      }
      if (paladinLvl >= 4) {
        const palDice = Math.ceil(paladinLvl / 2);
        const loHPool = Math.max(0, Math.floor(paladinLvl / 2) + chaMod);
        return {
          active: true,
          source: 'Paladin',
          effectiveLevel: paladinLvl,
          energyType: 'positive',
          diceCount: palDice,
          diceFormula: `${palDice}d6`,
          maxUses: Math.max(0, Math.floor(loHPool / 2) + extraUses),
          usesLayOnHands: true,
          layOnHandsCost: 2,
          dc: 10 + Math.floor(paladinLvl / 2) + chaMod + dcBonus,
          radiusFt: 30
        };
      }
      const antiDice = Math.ceil(antipaladinLvl / 2);
      const tocPool = Math.max(0, Math.floor(antipaladinLvl / 2) + chaMod);
      return {
        active: true,
        source: 'Antipaladin',
        effectiveLevel: antipaladinLvl,
        energyType: 'negative',
        diceCount: antiDice,
        diceFormula: `${antiDice}d6`,
        maxUses: Math.max(0, Math.floor(tocPool / 2) + extraUses),
        usesLayOnHands: false,
        layOnHandsCost: 0,
        usesTouchOfCorruption: true,
        touchOfCorruptionCost: 2,
        dc: 10 + Math.floor(antipaladinLvl / 2) + chaMod + dcBonus,
        radiusFt: 30
      };
    },

    // APG p.26 Alchemist Chassis (Extracts, Bombs, Mutagen)
    resolveAlchemistChassis(character, ctx = {}) {
      const cls = ctx.classLevels || _collectClassLevels(character);
      const alchLvl = Number(cls.alchemist) || 0;
      if (alchLvl < 1) return null;
      const intMod = Number.isFinite(Number(ctx.intMod ?? ctx.mods?.int))
        ? Number(ctx.intMod ?? ctx.mods?.int)
        : _core.calcAbilityMod(character?.abilities?.int ?? 10);
      const feats = _getFeatNameList(character);
      const extraBombs = feats.filter(f => f.id === 'feat-extra-bombs' || f.name === 'extra bombs').length * 2;
      const diceCount = Math.ceil(alchLvl / 2);
      const clampedLvl = Math.min(20, Math.max(1, alchLvl));
      const baseExtracts = ALCHEMIST_EXTRACTS_TABLE[clampedLvl] || [0, 1];
      const extractsPerDay = {};
      for (let sl = 1; sl < baseExtracts.length; sl++) {
        const bonus = intMod >= sl ? Math.floor((intMod - sl) / 4) + 1 : 0;
        extractsPerDay[sl] = baseExtracts[sl] + bonus;
      }
      return {
        level: alchLvl,
        extracts: {
          knownSource: 'spellbook',
          tradition: 'alchemy',
          castingAbility: 'int',
          asf: 0,
          dailyByLevel: extractsPerDay
        },
        bombs: {
          diceCount,
          damageFormula: `${diceCount}d6${intMod >= 0 ? '+' + intMod : intMod}`,
          splashDamage: Math.max(0, diceCount + intMod),
          maxPerDay: Math.max(1, alchLvl + intMod + extraBombs),
          dc: 10 + Math.floor(alchLvl / 2) + intMod,
          rangeFt: 20
        },
        mutagen: {
          durationMinutes: alchLvl * 10,
          naturalArmorBonus: 2,
          options: {
            str: { bonus: { str: 4 }, penalty: { int: -2 }, naturalArmor: 2 },
            dex: { bonus: { dex: 4 }, penalty: { wis: -2 }, naturalArmor: 2 },
            con: { bonus: { con: 4 }, penalty: { cha: -2 }, naturalArmor: 2 }
          }
        }
      };
    },

    // UC p.134 PF1e Firearm profile (Touch AC within first range increment, misfire, broken state)
    evaluateFirearmProfile(weapon, opts = {}) {
      if (!weapon || typeof weapon !== 'object') return null;
      const tags = Array.isArray(weapon.tags) ? weapon.tags.map(t => String(t).toLowerCase()) : [];
      const isFirearm = Boolean(weapon.isFirearm || weapon.firearm || weapon.misfire !== undefined || tags.includes('firearm'));
      if (!isFirearm) return null;
      const isAdvanced = Boolean(weapon.isAdvancedFirearm || tags.includes('advanced_firearm'));
      const baseRange = Math.max(5, Number(weapon.range ?? weapon.rangeIncrement ?? 20) || 20);
      const touchRangeLimitFt = isAdvanced ? baseRange * 5 : baseRange;
      const baseMisfire = Math.max(1, Number(weapon.misfire ?? 1) || 1);
      const isBroken = Boolean(weapon.broken || opts.broken);
      const misfireMax = isBroken ? (baseMisfire + 4) : baseMisfire;
      return {
        isFirearm: true,
        isAdvanced,
        resolvesVsTouchAc: true,
        touchRangeLimitFt,
        misfireMax,
        misfireExpanded: isBroken,
        isBroken,
        brokenPenalty: isBroken ? -2 : 0
      };
    },

    // UC p.9 / ACG p.56 Gunslinger Grit (WIS) & Swashbuckler Panache (CHA) pools
    resolveGritPanache(character, ctx = {}) {
      const cls = ctx.classLevels || _collectClassLevels(character);
      const gunLvl = Number(cls.gunslinger) || 0;
      const swashLvl = Number(cls.swashbuckler) || 0;
      if (gunLvl < 1 && swashLvl < 1) return null;
      const feats = _getFeatNameList(character);
      const extraGritCount = feats.filter(f => f.id === 'feat-extra-grit' || f.name === 'extra grit').length;
      const extraPanacheCount = feats.filter(f => f.id === 'feat-extra-panache' || f.name === 'extra panache').length;
      if (gunLvl >= 1) {
        const wisMod = Number.isFinite(Number(ctx.wisMod ?? ctx.mods?.wis))
          ? Number(ctx.wisMod ?? ctx.mods?.wis)
          : _core.calcAbilityMod(character?.abilities?.wis ?? 10);
        return {
          active: true,
          kind: 'grit',
          poolId: 'res-grit',
          label: 'Grit',
          stat: 'WIS',
          max: Math.max(1, wisMod) + (extraGritCount * 2),
          level: gunLvl
        };
      }
      const chaMod = Number.isFinite(Number(ctx.chaMod ?? ctx.mods?.cha))
        ? Number(ctx.chaMod ?? ctx.mods?.cha)
        : _core.calcAbilityMod(character?.abilities?.cha ?? 10);
      return {
        active: true,
        kind: 'panache',
        poolId: 'res-panache',
        label: 'Panache',
        stat: 'CHA',
        max: Math.max(1, chaMod) + (extraPanacheCount * 2),
        level: swashLvl
      };
    },

    // ACG p.8 Arcanist hybrid prepared-spontaneous casting & Arcane Reservoir
    resolveArcanistCasting(character, ctx = {}) {
      const cls = ctx.classLevels || _collectClassLevels(character);
      const arcLvl = Number(cls.arcanist) || 0;
      if (arcLvl < 1) return null;
      const intMod = Number.isFinite(Number(ctx.intMod ?? ctx.mods?.int))
        ? Number(ctx.intMod ?? ctx.mods?.int)
        : _core.calcAbilityMod(character?.abilities?.int ?? 10);
      const clampedLvl = Math.min(20, Math.max(1, arcLvl));
      const basePerDay = ARCANIST_SPELLS_PER_DAY[clampedLvl] || [0, 2];
      const basePrep = ARCANIST_SPELLS_PREPARED[clampedLvl] || [4, 2];
      const spellsPerDay = {};
      const preparedPerDay = {};
      for (let sl = 1; sl < basePerDay.length; sl++) {
        const bonus = intMod >= sl ? Math.floor((intMod - sl) / 4) + 1 : 0;
        spellsPerDay[sl] = basePerDay[sl] + bonus;
      }
      for (let sl = 0; sl < basePrep.length; sl++) {
        preparedPerDay[sl] = basePrep[sl];
      }
      const exploits = Array.isArray(character?.poolPicks) ? character.poolPicks : [];
      const feats = _getFeatNameList(character);
      const hasPotentMagic = exploits.some(p => p && /potent\s*magic/i.test(String(p.name || p.id || '')))
        || feats.some(f => /potent\s*magic/i.test(f.name || f.id || ''));
      return {
        active: true,
        arcanistLevel: arcLvl,
        castModel: 'hybrid_prep_spont',
        castingAbility: 'int',
        preparedPerDay,
        spellsPerDay,
        reservoir: {
          max: 3 + arcLvl,
          dailyStart: 3 + Math.floor(arcLvl / 2),
          boostMagnitude: hasPotentMagic ? 2 : 1
        }
      };
    },

    // PF1e CRB Table 3-8 Animal Companion & APG Table 2-9 Base Eidolon (Biped / Quadruped / Serpentine)
    resolveCompanionProgression(character, companionConfig, baseMonster, ctx = {}) {
      const cfg = companionConfig || {};
      const type = String(cfg.type || 'animal_companion').toLowerCase().trim();
      const effLvl = Math.max(1, Math.min(20, Math.floor(Number(ctx.effectiveLevel ?? cfg.effectiveLevel ?? character?.level ?? 1) || 1)));

      if (type === 'animal_companion') {
        const row = ANIMAL_COMPANION_TABLE[effLvl];
        const special = [];
        for (let i = 1; i <= effLvl; i++) {
          ANIMAL_COMPANION_TABLE[i].special.forEach(s => { if (s && !special.includes(s)) special.push(s); });
        }
        return {
          type: 'animal_companion',
          effectiveLevel: effLvl,
          hd: row.hd,
          bab: row.bab,
          saves: { fort: row.fort, ref: row.ref, will: row.will },
          skills: row.skills,
          feats: row.feats,
          naturalArmorBonus: row.natArmor,
          strDexBonus: row.strDex,
          bonusTricks: row.tricks,
          special
        };
      }

      if (type === 'eidolon') {
        const built = _evalEidolonState(character, cfg, ctx);
        return Object.assign({}, built.stats, { eidolonBuilder: built });
      }

      return null;
    },

    resolveEidolonBuilder(character, companionConfig, ctx = {}) {
      return _evalEidolonState(character, companionConfig, ctx);
    },

    // OA p.10-13 Kineticist Burn (reverse nonlethal floor), Elemental Overflow, Blast scaling & Gather Power
    resolveKineticistBurn(character, ctx = {}) {
      const cls = ctx.classLevels || _collectClassLevels(character);
      const kinLvl = Number(cls.kineticist) || 0;
      if (kinLvl < 1) return null;
      const conMod = Number.isFinite(Number(ctx.conMod ?? ctx.mods?.con))
        ? Number(ctx.conMod ?? ctx.mods?.con)
        : _core.calcAbilityMod(character?.abilities?.con ?? 10);
      const dexMod = Number.isFinite(Number(ctx.dexMod ?? ctx.mods?.dex))
        ? Number(ctx.dexMod ?? ctx.mods?.dex)
        : _core.calcAbilityMod(character?.abilities?.dex ?? 10);
      const maxBurn = Math.max(0, 3 + conMod + (Number(ctx.extraBurnMax) || 0));
      const rawBurn = ctx.burn ?? character?.resourcePools?.['res-burn'] ?? character?.burnCount ?? 0;
      const currentBurn = Math.max(0, Math.min(maxBurn, Math.floor(Number(rawBurn) || 0)));
      const nonlethalFloor = currentBurn * kinLvl;
      const overflowCap = kinLvl >= 3 ? Math.floor(kinLvl / 3) : 0;
      const overflowAttack = Math.min(currentBurn, overflowCap);
      const overflowDamage = overflowAttack * 2;
      let sizeBonusTier = 0;
      let sizeBonuses = [];
      if (kinLvl >= 16 && currentBurn >= 7) {
        sizeBonusTier = 3;
        sizeBonuses = [6, 4, 2];
      } else if (kinLvl >= 11 && currentBurn >= 5) {
        sizeBonusTier = 2;
        sizeBonuses = [4, 2, 2];
      } else if (kinLvl >= 6 && currentBurn >= 3) {
        sizeBonusTier = 1;
        sizeBonuses = [2, 2];
      }
      const diceCount = Math.ceil(kinLvl / 2);
      const physBonus = diceCount + conMod;
      const enBonus = Math.floor(conMod / 2);
      const physicalFormula = `${diceCount}d6${physBonus >= 0 ? '+' + physBonus : physBonus}`;
      const energyFormula = enBonus === 0 ? `${diceCount}d6` : `${diceCount}d6${enBonus > 0 ? '+' + enBonus : enBonus}`;
      const supercharge = kinLvl >= 11 ? 1 : 0;
      return {
        active: true,
        kineticistLevel: kinLvl,
        currentBurn,
        maxBurn,
        nonlethalFloor,
        overflow: {
          cap: overflowCap,
          attack: overflowAttack,
          damage: overflowDamage,
          sizeBonusTier,
          sizeBonuses
        },
        blast: {
          diceCount,
          physicalFormula,
          energyFormula,
          attackBonusDex: dexMod + overflowAttack
        },
        gatherPowerReduction: {
          move: 1 + supercharge,
          fullRound: 2 + supercharge,
          fullPlusMove: 3 + supercharge
        }
      };
    },

    // OA p.46 Occultist Mental Focus morning allocation & Resonant Power tiering
    resolveOccultistMentalFocus(character, ctx = {}) {
      const cls = ctx.classLevels || _collectClassLevels(character);
      const occLvl = Number(cls.occultist) || 0;
      if (occLvl < 1) return null;
      const intMod = Number.isFinite(Number(ctx.intMod ?? ctx.mods?.int))
        ? Number(ctx.intMod ?? ctx.mods?.int)
        : _core.calcAbilityMod(character?.abilities?.int ?? 10);
      const maxFocus = Math.max(1, occLvl + Math.max(0, intMod));
      const rawAlloc = ctx.allocations || character?.resourceAllocations?.['res-mental-focus'] || {};
      const schools = {};
      let allocatedTotal = 0;
      if (rawAlloc && typeof rawAlloc === 'object') {
        Object.entries(rawAlloc).forEach(([schoolKey, val]) => {
          const sk = String(schoolKey || '').toLowerCase().trim();
          const pts = Math.max(0, Math.floor(Number(val) || 0));
          if (!sk) return;
          allocatedTotal += pts;
          const schoolRes = { points: pts, tier: Math.floor(pts / 2) };
          if (sk === 'abjuration') {
            // Exact OA p.48 Warding Talisman: +1 per 2 pts (min +1 at 1 pt)
            schoolRes.resistanceBonus = pts >= 1 ? Math.min(5, Math.max(1, Math.floor(pts / 2))) : 0;
          } else if (sk === 'transmutation') {
            // Exact OA p.55 Physical Enhancement: +2 at 3 pts, +4 at 6 pts, +6 at 12 pts
            schoolRes.enhancementBonus = pts >= 12 ? 6 : (pts >= 6 ? 4 : (pts >= 3 ? 2 : 0));
          }
          schools[sk] = schoolRes;
        });
      }
      const genericPool = Math.max(0, maxFocus - allocatedTotal);
      return {
        active: true,
        occultistLevel: occLvl,
        maxFocus,
        allocatedTotal,
        genericPool,
        overAllocated: allocatedTotal > maxFocus,
        schools
      };
    },

    // ACG p.27 Hunter Animal Focus (applied to master + companion) & auto-shared Teamwork Feats (Lv 3+)
    resolveHunterFocus(character, companion, ctx = {}) {
      const cls = ctx.classLevels || _collectClassLevels(character);
      const hunLvl = Number(cls.hunter) || 0;
      if (hunLvl < 1) return null;
      const tier = hunLvl >= 15 ? 3 : (hunLvl >= 8 ? 2 : 1);
      const statBonus = tier === 3 ? 6 : (tier === 2 ? 4 : 2);
      const skillBonus = tier === 3 ? 8 : (tier === 2 ? 6 : 4);
      const speedBonus = tier === 3 ? 20 : (tier === 2 ? 10 : 5);
      const rawAspect = ctx.aspect ?? character?.activePersona?.animalFocus ?? character?.animalFocus ?? null;
      const aspectList = (Array.isArray(rawAspect) ? rawAspect : (rawAspect ? [rawAspect] : []))
        .map(a => String(a || '').toLowerCase().trim())
        .filter(a => a && HUNTER_ANIMAL_FOCUS_ASPECTS[a]);
      const masterBonuses = [];
      const companionBonuses = [];
      aspectList.forEach(aid => {
        const def = HUNTER_ANIMAL_FOCUS_ASPECTS[aid];
        const bonusVal = def.kind === 'stat' ? statBonus : (def.kind === 'skill' ? skillBonus : (def.kind === 'speed' ? speedBonus : 1));
        const bonusType = (def.kind === 'stat' || def.kind === 'speed') ? 'Enhancement' : (def.kind === 'skill' ? 'Competence' : 'Untyped');
        const entry = { aspect: aid, kind: def.kind, target: def.target, value: bonusVal, type: bonusType, label: def.label };
        masterBonuses.push(entry);
        companionBonuses.push(Object.assign({}, entry));
      });
      const teamworkShareActive = hunLvl >= 3;
      const featNames = _getFeatNameList(character);
      const sharedTeamworkFeats = [];
      const seenTw = new Set();
      if (teamworkShareActive) {
        featNames.forEach(f => {
          const displayNm = String(f?.displayName || f?.name || '').trim();
          const low = String(f?.name || displayNm).toLowerCase().trim();
          if (!low || seenTw.has(low)) return;
          const isTwCat = /teamwork/i.test(String(f?.category || ''));
          if (isTwCat || PF1_TEAMWORK_FEAT_SET.has(low)) {
            seenTw.add(low);
            sharedTeamworkFeats.push(displayNm);
          }
        });
      }
      return {
        active: true,
        hunterLevel: hunLvl,
        tier,
        statBonus,
        skillBonus,
        activeAspects: aspectList,
        masterBonuses,
        companionBonuses,
        sharedTeamworkFeats,
        teamworkShareActive
      };
    },

    // OA p.76-83 Spiritualist Phantom progression & Ectoplasmic vs Incorporeal phase toggle
    resolvePhantomStats(character, phantomConfig = {}, ctx = {}) {
      const cls = ctx.classLevels || _collectClassLevels(character);
      const effLvlRaw = Number(ctx.effectiveLevel ?? phantomConfig?.effectiveLevel ?? cls.spiritualist ?? 0);
      const effLvl = Math.floor(effLvlRaw);
      if (effLvl < 1) return null;
      const clampedLvl = Math.min(20, effLvl);
      const row = PHANTOM_TABLE[clampedLvl];
      const phase = String(phantomConfig?.phase || 'ectoplasmic').toLowerCase().trim() === 'incorporeal'
        ? 'incorporeal'
        : 'ectoplasmic';
      const rawFocus = String(phantomConfig?.emotionalFocus || 'dedication').toLowerCase().trim();
      const emotionalFocus = PHANTOM_EMOTIONAL_FOCUS[rawFocus] ? rawFocus : 'dedication';
      const emoAdj = PHANTOM_EMOTIONAL_FOCUS[emotionalFocus];
      const goodSaves = Array.isArray(emoAdj.goodSaves) ? emoAdj.goodSaves : ['fort', 'will'];
      const abilities = {
        str: phase === 'incorporeal' ? null : (12 + (emoAdj.str || 0)),
        dex: 14 + row.dexCha + (emoAdj.dex || 0),
        con: 13 + (emoAdj.con || 0),
        int: 7 + (emoAdj.int || 0),
        wis: 10 + (emoAdj.wis || 0),
        cha: 13 + row.dexCha + (emoAdj.cha || 0)
      };
      const strMod = abilities.str === null ? 0 : _core.calcAbilityMod(abilities.str);
      const dexMod = _core.calcAbilityMod(abilities.dex);
      const conMod = _core.calcAbilityMod(abilities.con);
      const wisMod = _core.calcAbilityMod(abilities.wis);
      const chaMod = _core.calcAbilityMod(abilities.cha);
      const saves = {
        fort: (goodSaves.includes('fort') ? row.good : row.bad) + conMod,
        ref: (goodSaves.includes('ref') ? row.good : row.bad) + dexMod,
        will: (goodSaves.includes('will') ? row.good : row.bad) + wisMod
      };
      const hpMax = Math.max(row.hd, row.hd * (6 + conMod));
      const slamDie = clampedLvl >= 17 ? '2d8'
        : (clampedLvl >= 13 ? '2d6'
          : (clampedLvl >= 9 ? '1d10'
            : (clampedLvl >= 5 ? '1d8' : '1d6')));
      let acNaturalArmor = 0;
      let acDeflection = 0;
      let acTotal = 10 + dexMod;
      let acTouch = 10 + dexMod;
      let slamAttack = null;
      let dr = [];
      let traits = [];
      if (phase === 'incorporeal') {
        acDeflection = Math.max(1, chaMod) + row.armor;
        acTotal = 10 + dexMod + acDeflection;
        acTouch = acTotal;
        slamAttack = { bonus: row.bab + dexMod, damage: slamDie, strMod: 0, isTouch: true, incorporeal: true };
        dr = [];
        traits = ['Incorporeal', 'Immune to nonmagical attacks', 'Half damage from magic weapons (except force/ghost touch)'];
      } else {
        acNaturalArmor = row.armor;
        acTotal = 10 + dexMod + acNaturalArmor;
        acTouch = 10 + dexMod;
        slamAttack = {
          bonus: row.bab + strMod,
          damage: slamDie,
          strMod,
          isTouch: false,
          incorporeal: false
        };
        dr = clampedLvl >= 5 ? [{ value: clampedLvl >= 15 ? 10 : 5, bypass: 'slashing' }] : [];
        traits = ['Ectoplasmic', 'Darkvision 60 ft.'];
      }
      return {
        active: true,
        effectiveLevel: clampedLvl,
        phase,
        emotionalFocus,
        availableFocuses: Object.keys(PHANTOM_EMOTIONAL_FOCUS),
        goodSaves: goodSaves.slice(),
        hd: row.hd,
        bab: row.bab,
        hpMax,
        abilities,
        saves,
        ac: { total: acTotal, touch: acTouch, deflection: acDeflection, naturalArmor: acNaturalArmor },
        slamAttack,
        dr,
        traits
      };
    },

    // PF1e-owned transient persona overlay (Medium Spirit + Influence, Vigilante Dual Identity, Shaman Wandering Spirit)
    resolveActivePersona(character, ctx = {}) {
      const p = character && character.activePersona;
      if (!p || typeof p !== 'object' || p.active === false) return null;
      const kind = String(p.kind || 'custom').toLowerCase().trim();
      const cls = ctx.classLevels || _collectClassLevels(character);
      const medLvl = Math.max(1, Number(cls.medium) || 1);
      const spiritVal = 1 + Math.floor(medLvl / 4);
      const MEDIUM_SPIRIT_DEFAULTS = {
        champion: { name: 'Champion Spirit', effects: [
          { id: 'med-champ-atk', type: 'stat', target: 'attack.all', value: spiritVal, bonusType: 'Untyped' },
          { id: 'med-champ-dmg', type: 'stat', target: 'damage.all', value: spiritVal, bonusType: 'Untyped' }
        ]},
        guardian: { name: 'Guardian Spirit', effects: [
          { id: 'med-guard-ac', type: 'stat', target: 'ac', value: spiritVal, bonusType: 'Untyped' },
          { id: 'med-guard-fort', type: 'stat', target: 'save.fort', value: spiritVal, bonusType: 'Untyped' }
        ]},
        archmage: { name: 'Archmage Spirit', effects: [
          { id: 'med-arch-conc', type: 'stat', target: 'concentration', value: spiritVal, bonusType: 'Untyped' }
        ]},
        hierophant: { name: 'Hierophant Spirit', effects: [
          { id: 'med-hier-will', type: 'stat', target: 'save.will', value: spiritVal, bonusType: 'Untyped' }
        ]},
        trickster: { name: 'Trickster Spirit', effects: [
          { id: 'med-trick-sk', type: 'stat', target: 'skill.all', value: spiritVal, bonusType: 'Untyped' }
        ]},
        marshal: { name: 'Marshal Spirit', effects: [
          { id: 'med-marsh-init', type: 'stat', target: 'initiative', value: spiritVal, bonusType: 'Untyped' }
        ]}
      };
      if (kind === 'medium_spirit') {
        const spiritKey = String(p.spirit || p.id || 'champion').toLowerCase().trim();
        const def = MEDIUM_SPIRIT_DEFAULTS[spiritKey] || MEDIUM_SPIRIT_DEFAULTS.champion;
        const influence = Math.max(0, Math.min(6, Math.floor(Number(p.influence ?? 0) || 0)));
        return {
          active: true,
          kind,
          id: p.id || `persona-spirit-${spiritKey}`,
          spirit: spiritKey,
          name: p.name || def.name,
          spiritBonus: spiritVal,
          influence,
          npcControlRisk: influence >= 6,
          tabooActive: Boolean(p.taboo),
          effects: (Array.isArray(p.effects) && p.effects.length > 0) ? p.effects : def.effects
        };
      }
      if (kind === 'vigilante_identity') {
        const identity = String(p.identity || 'vigilante').toLowerCase().trim() === 'social' ? 'social' : 'vigilante';
        return {
          active: true,
          kind,
          id: p.id || `persona-vig-${identity}`,
          name: p.name || (identity === 'social' ? 'Social Identity' : 'Vigilante Identity'),
          identity,
          renownActive: Boolean(p.renownActive),
          seamlessGuiseBonus: 20,
          effects: Array.isArray(p.effects) ? p.effects : []
        };
      }
      if (kind === 'shaman_wandering_spirit') {
        const spiritId = String(p.spiritId || p.spirit || p.id || '').trim();
        return {
          active: true,
          kind,
          id: p.id || `persona-shaman-${spiritId || 'spirit'}`,
          spiritId,
          spiritName: p.spiritName || p.name || spiritId || 'Wandering Spirit',
          name: p.name || p.spiritName || 'Wandering Spirit',
          hexes: Array.isArray(p.hexes) ? p.hexes.slice() : [],
          effects: Array.isArray(p.effects) ? p.effects : []
        };
      }
      return {
        active: true,
        kind,
        id: p.id || 'persona-custom',
        name: p.name || 'Active Persona',
        effects: Array.isArray(p.effects) ? p.effects : []
      };
    },

    // Computes a class's actual BAB contribution and delta to full BAB (supports standard & fractional progression)
    getClassBabContribution(character, classId, opts = {}) {
      const clsKey = String(classId || 'cls-monk').replace(/^cls-/, '').toLowerCase().trim();
      const clsMap = (opts.classLevels || _collectClassLevels(character)) || {};
      const clsLvl = Number(clsMap[clsKey]) || 0;
      if (clsLvl <= 0) return { classLevel: 0, rate: 0, currentContribution: 0, fullBabDelta: 0 };
      const getRateFor = (k) => {
        const comp = root?.SrdCompendium;
        if (comp && typeof comp.getById === 'function') {
          const ent = comp.getById(`cls-${k}`) || (typeof comp.getByName === 'function' ? comp.getByName(k, 'Class') : null);
          const raw = String(ent?.progression?.bab ?? ent?.bab ?? '').toLowerCase().trim();
          if (raw === 'good' || raw === 'high' || raw === 'full' || raw === '1' || raw === '1/1') return 1;
          if (raw === 'medium' || raw === 'average' || raw === '3/4' || raw === '0.75') return 0.75;
          if (raw === 'poor' || raw === 'low' || raw === '1/2' || raw === '0.5') return 0.5;
        }
        if (/^(fighter|paladin|barbarian|ranger|cavalier|antipaladin|gunslinger|samurai|brawler|bloodrager|hunter|slayer|swashbuckler|shifter)$/.test(k)) return 1;
        if (/^(wizard|sorcerer|witch|arcanist|adept|commoner)$/.test(k)) return 0.5;
        return 0.75;
      };
      const rate = getRateFor(clsKey);
      if (rate >= 1) return { classLevel: clsLvl, rate: 1, currentContribution: clsLvl, fullBabDelta: 0 };
      const isFractional = String(character?.settings?.progressionSystem || '').toLowerCase() === 'fractional';
      if (isFractional) {
        let totalCur = 0;
        let totalFull = 0;
        Object.entries(clsMap).forEach(([k, v]) => {
          const lv = Number(v) || 0;
          if (lv <= 0) return;
          const r = getRateFor(k);
          totalCur += lv * r;
          totalFull += lv * (k === clsKey ? 1 : r);
        });
        const curInt = Math.floor(totalCur + 1e-9);
        const fullInt = Math.floor(totalFull + 1e-9);
        return { classLevel: clsLvl, rate, currentContribution: Math.floor(clsLvl * rate + 1e-9), fullBabDelta: Math.max(0, fullInt - curInt) };
      }
      const curContribution = Math.floor(clsLvl * rate + 1e-9);
      return { classLevel: clsLvl, rate, currentContribution: curContribution, fullBabDelta: Math.max(0, clsLvl - curContribution) };
    },

    assistant: {
      displayName: 'PF1e',
      shortTag: 'PF1',
      promptVersion: 'pf1-v1',
      memoryNamespace: 'pf1',
      compendiumScope: { rulesetId: 'pf1' },
      bookAbbrevs: ['CRB', 'APG', 'B1', 'UM', 'UC', 'ACG', 'PU', 'OA'],
      editionGuard: [
        'Advantage / Disadvantage (5e)',
        'Bonus Action / concentration limit (5e)',
        'Short Rest Hit Dice spending (5e)',
        '3-Action Economy / Degrees of Success / Proficiency Ranks (PF2e)',
        'Grapple-only opposed check (legacy d20)'
      ],
      commandCapabilities: [
        'next_round', 'long_rest', 'short_rest', 'roll_init', 'toggle_action',
        'attack', 'full_attack', 'aoo', 'roll_save', 'roll_skill', 'roll_dice',
        'open_level_up', 'open_guide', 'hp', 'cast_spell', 'toggle_buff',
        'add_feat', 'add_item', 'use_ability', 'stat_adjust', 'switch_tab',
        'undo', 'open_crafter', 'add_note', 'remember_pref',
        'comp_hp', 'comp_attack', 'comp_full_attack', 'comp_save', 'comp_switch', 'comp_open'
      ],
      crafterPromptFragment: 'Pure Canonical V3 PF1e entry (effects/modes/powers/choices)',

      stackingSummary() {
        const stacking = (PF1Ruleset.stackingBonusTypes || []).join(', ');
        const nonStacking = (PF1Ruleset.bonusTypes || [])
          .filter(b => b && !b.stacks && b.id !== 'Penalty')
          .map(b => b.id)
          .join(', ');
        return `Same-type bonuses do NOT stack (highest wins). Stacking types: ${stacking}. Non-stacking types include: ${nonStacking}. Trait bonuses do not stack with other Trait bonuses.`;
      },

      actionEconomySummary() {
        return 'Per round: 1 Standard + 1 Move (or 1 Full-Round) + 1 Swift (or 1 Immediate, consuming next Swift) + Free actions.';
      },

      buildTacticalSnapshot(derived, char) {
        if (!derived || !char) return null;
        const stackingSet = new Set((PF1Ruleset.stackingBonusTypes || []).map(s => String(s).toLowerCase()));
        const entries = Array.isArray(derived.lego?.entries) ? derived.lego.entries : [];
        const SAVE_POOL = ['Resistance', 'Morale', 'Luck', 'Insight', 'Sacred', 'Profane', 'Competence', 'Alchemical', 'Circumstance', 'Trait'];
        const AC_POOL = ['Armor', 'Shield', 'Natural Armor', 'Deflection', 'Dodge', 'Insight', 'Luck', 'Sacred', 'Profane', 'Morale', 'Circumstance', 'Trait'];

        function collectOccupied(pred, pool) {
          const occupied = {};
          for (const ent of entries) {
            const mods = Array.isArray(ent?.modifiers) ? ent.modifiers : [];
            for (const m of mods) {
              if (!m || !pred(String(m.target || '').toLowerCase())) continue;
              const val = Number(m.value);
              if (!Number.isFinite(val) || val === 0) continue;
              const rawType = String(m.type || 'Untyped').trim() || 'Untyped';
              const src = String(m.source || ent.name || 'Active Effect').trim();
              if (!occupied[rawType] || Math.abs(val) > Math.abs(occupied[rawType].v)) {
                occupied[rawType] = { v: val, src };
              }
            }
          }
          const openTypes = pool.filter(t => stackingSet.has(t.toLowerCase()) || !Object.keys(occupied).some(k => k.toLowerCase() === t.toLowerCase()));
          return { occupied, openTypes };
        }

        const saves = {};
        const saveDetail = derived.saves?.detail || {};
        for (const key of ['fort', 'ref', 'will']) {
          const det = saveDetail[key] || {};
          const { occupied, openTypes } = collectOccupied(t => t === 'save.all' || t === `save.${key}`, SAVE_POOL);
          saves[key] = { total: Number(derived.saves?.[key] ?? det.total ?? 0), base: Number(det.base ?? 0), ability: Number(det.ability ?? 0), occupied, openTypes };
        }
        const acScan = collectOccupied(t => t === 'ac' || t === 'ac.total' || t.startsWith('ac.'), AC_POOL);
        const usedSlots = new Set();
        const markSlot = (raw) => {
          const lc = String(raw || '').trim().toLowerCase();
          if (!lc) return;
          const hit = PF1Ruleset.bodySlots.find(s => s.toLowerCase() === lc);
          if (hit) usedSlots.add(hit);
        };
        if (char.bodySlots && typeof char.bodySlots === 'object') {
          Object.entries(char.bodySlots).forEach(([k, v]) => {
            if (!v || typeof v !== 'object' || !v.name || v.name === 'None' || v.active === false) return;
            markSlot(v.bodySlot || v.slot || k);
          });
        }
        const openBodySlots = PF1Ruleset.bodySlots.filter(s => !usedSlots.has(s));
        return {
          ruleset: 'pf1',
          saves,
          ac: {
            total: Number(derived.ac?.total ?? 10),
            touch: Number(derived.ac?.touch ?? 10),
            flatFooted: Number(derived.ac?.flatFooted ?? derived.ac?.flat ?? 10),
            occupied: acScan.occupied,
            openTypes: acScan.openTypes
          },
          combatManeuvers: derived.combat?.maneuvers || null,
          openBodySlots,
          activeBuffs: (Array.isArray(char.buffs) ? char.buffs : []).filter(b => b && b.active !== false && b.name).slice(0, 16).map(b => b.name),
          candidates: { preparedSpells: [], knownSpells: [], consumables: [], feats: (Array.isArray(char.feats) ? char.feats : []).map(f => typeof f === 'string' ? f : f?.name).filter(Boolean).slice(0, 24) }
        };
      }
    },

    getUsageModesResetOn: _core.getUsageModesResetOn,

    // PF1e OGL 1.0a Default Quick-Buff & Debuff Presets (zero ToB / zero 3.5e item/tier bleed)
    getDefaultBuffSpecs() {
      return [
        { id: 'buf-mage-armor', srdId: 'spl-mage-armor', name: 'Mage Armor', category: 'AC', durationCategory: 'hour', rounds: 50, durationText: '1 hr / CL', notes: '+4 Armor bonus to AC (does not stack with worn armor; highest applies)', fallbackEffects: [{ type: 'stat', targets: ['ac.armor'], mode: 'flat', value: 4, btype: 'Armor' }] },
        { id: 'buf-shield', srdId: 'spl-shield', name: 'Shield (Spell)', category: 'AC', rounds: 10, durationText: '1 min / CL', notes: '+4 Shield bonus to AC; negates Magic Missile attacks', ruleFlags: { immuneMagicMissile: true }, fallbackEffects: [{ type: 'stat', targets: ['ac.shield'], mode: 'flat', value: 4, btype: 'Shield' }] },
        { id: 'buf-bulls-strength', srdId: 'spl-bulls-strength', name: "Bull's Strength", source: 'Spell / Potion', category: 'Stat', rounds: 10, durationText: '1 min / CL', notes: '+4 Enhancement bonus to STR (does not stack with Belt of Giant Strength)', fallbackEffects: [{ type: 'stat', targets: ['ability.str'], mode: 'flat', value: 4, btype: 'Enhancement' }] },
        { id: 'buf-cats-grace', srdId: 'spl-cats-grace', name: "Cat's Grace", source: 'Spell / Potion', category: 'Stat', rounds: 10, durationText: '1 min / CL', notes: '+4 Enhancement bonus to DEX (does not stack with Belt of Incredible Dexterity)', fallbackEffects: [{ type: 'stat', targets: ['ability.dex'], mode: 'flat', value: 4, btype: 'Enhancement' }] },
        { id: 'buf-bears-endurance', srdId: 'spl-bears-endurance', name: "Bear's Endurance", source: 'Spell / Potion', category: 'Stat', rounds: 10, durationText: '1 min / CL', notes: '+4 Enhancement bonus to CON (+2 HP/level, +2 Fortitude save)', fallbackEffects: [{ type: 'stat', targets: ['ability.con'], mode: 'flat', value: 4, btype: 'Enhancement' }] },
        { id: 'buf-haste', srdId: 'spl-haste', name: 'Haste', category: 'Combat', rounds: 6, durationText: '1 rd / CL', notes: '+1 Attack, +1 Dodge AC, +1 Reflex, +30 ft. Speed, +1 extra attack on Full Attack', ruleFlags: { hasted: true, extraAttackFullAttack: true }, fallbackEffects: [{ type: 'stat', targets: ['attack.all'], mode: 'flat', value: 1, btype: 'Untyped' }, { type: 'stat', targets: ['ac.dodge', 'save.ref'], mode: 'flat', value: 1, btype: 'Dodge' }, { type: 'stat', targets: ['speed.all'], mode: 'flat', value: 30, btype: 'Enhancement' }] },
        { id: 'buf-bless', srdId: 'spl-bless', name: 'Bless', category: 'Morale', rounds: 10, durationText: '1 min / CL', notes: '+1 Morale bonus on attack rolls and saving throws against fear', fallbackEffects: [{ type: 'stat', targets: ['attack.all'], mode: 'flat', value: 1, btype: 'Morale' }] },
        { id: 'buf-prayer-positive', srdId: 'spl-prayer', name: 'Prayer', category: 'Luck', rounds: 6, durationText: '1 rd / CL', notes: '+1 Luck bonus on attack rolls, weapon damage, saves, and skill checks', fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'damage.weapon', 'save.all', 'skill.all'], mode: 'flat', value: 1, btype: 'Luck' }] },
        { id: 'buf-barkskin', srdId: 'spl-barkskin', name: 'Barkskin', category: 'AC', rounds: 50, durationText: '10 min / CL', notes: '+2 to +5 Enhancement bonus to Natural Armor (+1 per 3 CL above 3rd, max +5 at CL 12)', fallbackEffects: [{ type: 'stat', targets: ['ac.natural'], mode: 'formula', formula: '2 + min(3, max(0, floor((@cl - 3) / 3)))', btype: 'Natural Armor Enhancement' }] },
        { id: 'buf-shield-of-faith', srdId: 'spl-shield-of-faith', name: 'Shield of Faith', category: 'AC', rounds: 10, durationText: '1 min / CL', notes: '+2 to +5 Deflection bonus to AC (+1 per 6 CL, max +5 at CL 18)', fallbackEffects: [{ type: 'stat', targets: ['ac.deflection'], mode: 'formula', formula: '2 + min(3, floor(@cl / 6))', btype: 'Deflection' }] },
        { id: 'buf-divine-favor', srdId: 'spl-divine-favor', name: 'Divine Favor', category: 'Combat', rounds: 10, durationText: '1 min', notes: '+1 to +3 Luck bonus on attack and weapon damage rolls (+1 per 3 CL, min +1, max +3)', fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'damage.weapon'], mode: 'formula', formula: 'min(3, max(1, floor(@cl / 3)))', btype: 'Luck' }] },
        // PF1e CRB p.37 Inspire Courage tiers: +1 (Lv 1-4), +2 (Lv 5-10), +3 (Lv 11-16), +4 (Lv 17+)
        ...[[1, 'Bard 1-4'], [2, 'Bard 5-10'], [3, 'Bard 11-16'], [4, 'Bard 17+']].map(([n, tier]) => ({
          id: `buf-inspire-courage-${n}`, srdId: `buf-inspire-courage-${n}`, name: `Inspire Courage +${n}`, source: `Bardic Performance (${tier})`, category: 'Morale', durationCategory: 'short', rounds: 1, durationText: 'While the bard performs',
          notes: `+${n} Morale bonus on saves vs. charm and fear, +${n} Competence bonus on attack and weapon damage rolls (PF1e CRB p.37)`,
          fallbackEffects: [
            { type: 'stat', targets: ['atk.all', 'dmg.weapon'], mode: 'flat', value: n, btype: 'Competence' },
            { type: 'when', flow: 'while', branches: [{ condKind: 'situational', condText: 'vs. Charm and Fear Effects', effects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: n, btype: 'Morale' }] }] }
          ]
        })),
        { id: 'buf-inspire-greatness', srdId: 'buf-inspire-greatness', name: 'Inspire Greatness', source: 'Bardic Performance (Bard 9+)', category: 'Morale', durationCategory: 'short', rounds: 1, durationText: 'While the bard performs', notes: '+2 Competence bonus on attack rolls, +1 Competence bonus on Fortitude saves. The 2 bonus Hit Dice (2d10 temporary hit points) are not applied automatically.', fallbackEffects: [{ type: 'stat', targets: ['atk.all'], mode: 'flat', value: 2, btype: 'Competence' }, { type: 'stat', targets: ['save.fort'], mode: 'flat', value: 1, btype: 'Competence' }] },
        { id: 'buf-inspire-heroics', srdId: 'buf-inspire-heroics', name: 'Inspire Heroics', source: 'Bardic Performance (Bard 15+)', category: 'Morale', durationCategory: 'short', rounds: 1, durationText: 'While the bard performs', notes: '+4 Morale bonus on saving throws and +4 Dodge bonus to AC', fallbackEffects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: 4, btype: 'Morale' }, { type: 'stat', targets: ['ac.dodge'], mode: 'flat', value: 4, btype: 'Dodge' }] }
      ];
    },

    getDefaultDebuffSpecs() {
      return [
        { id: 'cnd-energy-drained', srdId: 'cnd-energy-drained', lookupType: 'Condition', name: 'Energy Drain (-4 Lvl)', type: 'Condition', source: 'Spell / Undead', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: null, durationText: 'Permanent (Requires Restoration)', negativeLevels: 4, notes: 'PF1e RAW: 4 Negative Levels! -4 on attack rolls, saving throws, skill checks, ability checks, CMB, CMD, and -20 Max/Current HP.', ruleFlags: { actionRestriction: 'Energy Drained (-4 Negative Levels): -4 on all attacks, saves, skills, ability checks, CMB, CMD, and -20 Max HP.' }, fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'save.all', 'skill.all'], mode: 'flat', value: -4, btype: 'Penalty' }, { type: 'stat', targets: ['hp.max'], mode: 'flat', value: -20, btype: 'Penalty' }] },
        { id: 'cnd-sickened', srdId: 'cnd-sickened', lookupType: 'Condition', name: 'Sickened', type: 'Condition', source: 'Condition', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: 10, durationText: '10 Rounds', notes: 'PF1e RAW: -2 penalty on all attack rolls, weapon damage rolls, saving throws, skill checks, and ability checks', fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'damage.weapon', 'save.all', 'skill.all'], mode: 'flat', value: -2, btype: 'Penalty' }] },
        { id: 'cnd-shaken', srdId: 'cnd-shaken', lookupType: 'Condition', name: 'Shaken', type: 'Condition', source: 'Condition', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: 10, durationText: '10 Rounds', notes: 'PF1e RAW: Fear condition. -2 penalty on attack rolls, saving throws, skill checks, and ability checks', fallbackEffects: [{ type: 'stat', targets: ['attack.all', 'save.all', 'skill.all'], mode: 'flat', value: -2, btype: 'Penalty' }] },
        { id: 'cnd-fatigued', srdId: 'cnd-fatigued', lookupType: 'Condition', name: 'Fatigued', type: 'Condition', source: 'Condition', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: null, durationText: '8 Hours Rest', notes: 'PF1e RAW: Cannot run or charge; -2 penalty to STR and DEX.', ruleFlags: { actionRestriction: 'Cannot run or charge (-2 Str, -2 Dex). 8 hours complete rest removes Fatigue.' }, fallbackEffects: [{ type: 'stat', targets: ['ability.str', 'ability.dex'], mode: 'flat', value: -2, btype: 'Penalty' }] },
        { id: 'cnd-entangled', srdId: 'cnd-entangled', lookupType: 'Condition', name: 'Entangled', type: 'Condition', source: 'Condition', category: 'Debuff', durationCategory: 'condition', isDebuff: true, rounds: 5, durationText: '5 Rounds', notes: 'PF1e RAW: Move at half speed, cannot run or charge, -2 penalty on attack rolls, -4 penalty to DEX (-2 AC and -2 Reflex)', ruleFlags: { halfSpeed: true, actionRestriction: 'Ensnared: moves at half speed, cannot run or charge, Concentration DC 15 + spell level to cast.' }, fallbackEffects: [{ type: 'stat', targets: ['attack.all'], mode: 'flat', value: -2, btype: 'Penalty' }, { type: 'stat', targets: ['ability.dex'], mode: 'flat', value: -4, btype: 'Penalty' }] },
        { id: 'buf-prayer-negative', srdId: 'buf-prayer-negative', name: 'Prayer (Foe)', type: 'Condition', source: 'Spell', category: 'Debuff', durationCategory: 'short', isDebuff: true, rounds: 6, durationText: '1 rd / CL', notes: 'PF1e RAW: -1 penalty on attack rolls, weapon damage rolls, saves, and skill checks (enemy of the Prayer caster)', fallbackEffects: [{ type: 'stat', targets: ['atk.all', 'dmg.weapon', 'save.all', 'skill.all'], mode: 'flat', value: -1, btype: 'Penalty' }] },
        { id: 'buf-slow', srdId: 'spl-slow', lookupType: 'Spell', name: 'Slow (Spell)', type: 'Condition', source: 'Spell', category: 'Debuff', durationCategory: 'short', isDebuff: true, rounds: 6, durationText: '1 rd / CL', notes: 'PF1e RAW: Staggered (single move or standard action per turn), -1 penalty to AC, attack rolls, and Reflex saves, half speed', ruleFlags: { halfSpeed: true, actionRestriction: 'Slowed: Only a single Move or Standard action per turn, moves at half speed.' }, fallbackEffects: [{ type: 'stat', targets: ['ac.total', 'attack.all', 'save.ref'], mode: 'flat', value: -1, btype: 'Penalty' }] }
      ];
    },

    // PF1e CRB p.562: +1 Magic, +3 Cold Iron & Silver, +4 Adamantine, +5 Alignment.
    resolveDrEnhancementBypass(enhancementBonus) {
      const e = Math.floor(Number(enhancementBonus) || 0);
      if (e < 1) return [];
      const out = ['Magic'];
      if (e >= 3) out.push('Cold Iron', 'Silver');
      if (e >= 4) out.push('Adamantine');
      if (e >= 5) out.push('Alignment');
      return out;
    },

    // PF1e CRB p.189: CON check DC 10 with penalty equal to negative HP (equivalently DC 10 + |neg HP|).
    resolveStabilizeCheck(ctx = {}) {
      const negPenalty = Math.abs(Math.min(0, Number(ctx.currentHp) || 0));
      const conMod = Number.isFinite(Number(ctx.conMod))
        ? Number(ctx.conMod)
        : _core.calcAbilityMod(ctx.conScore ?? 10);
      const dc = 10 + negPenalty;
      const mod = conMod + (Number(ctx.bonus) || 0);
      return {
        kind: 'con_check',
        die: '1d20',
        targetMax: null,
        dc,
        modifier: mod,
        negHpPenalty: -negPenalty,
        label: `Stabilize (CON DC ${dc})`,
        formula: `1d20${mod >= 0 ? '+' + mod : mod}`,
        successText: `CON check vs DC ${dc} (10 + ${negPenalty} negative HP)`
      };
    },

    // PF1e CRB p.189: Healthy (>0), Staggered (nl == cur), Unconscious (nl > cur), Disabled (0), Dying (-1 to -(CON-1)), Dead (<= -CON)
    evaluateHpCondition(hpObj, opts = {}) {
      const hp = hpObj && typeof hpObj === 'object' ? hpObj : {};
      const cur = Number(hp.current ?? hp.max ?? 1);
      const nl = Math.max(0, Number(hp.nonlethal) || 0);
      const deathThreshold = PF1Ruleset.getDeathHpThreshold(opts);
      if (cur <= deathThreshold) return { status: 'dead', label: 'Dead', severity: 'fatal', badge: '💀 Dead' };
      if (cur <= -1) return { status: 'dying', label: 'Dying', severity: 'critical', badge: '🩸 Dying' };
      if (cur === 0) return { status: 'disabled', label: 'Disabled', severity: 'warn', badge: '⚠️ Disabled' };
      if (nl > cur) return { status: 'unconscious', label: 'Unconscious', severity: 'warn', badge: '💤 Unconscious' };
      if (nl > 0 && nl === cur) return { status: 'staggered', label: 'Staggered', severity: 'warn', badge: '💫 Staggered' };
      return { status: 'healthy', label: 'Healthy', severity: 'ok', badge: '' };
    },

    ruleMaster: {
      edition: 'PF1e',
      official: 'Official PF1e OGL',
      officialLow: 'official PF1e OGL',
      rulesetJsonFragment: '\n      "ruleset": "pf1",',
      includeRulesetField: true,
      appTitle: 'Joyful-Fermi PF1e',
      sourceHint: 'PF1e OGL book (CRB, APG, B1, UM, UC, ACG, PU, OA)',
      defaultSource: 'CRB / PF1e OGL',
      classSourceHint: 'CRB, APG, UM, UC, ACG, PU, or OA',
      classSkillsExample: '"perception", "knowledge_planes"',
      monsterCombatField: '"cmb": 6,\n        "cmd": 18,',
      monsterCombatNote: 'cmb, cmd',
      rawLine: 'STRICT PF1e OGL 1.0a RAW ONLY (CRB, APG, B1, UM, UC, ACG, PU, OA; NEVER 5e Advantage/Proficiency, PF2e 3-action, or foreign-edition rules). Output canonical English Title Case. NEVER emit U+1F3B2 die emoji.',
      rawGuardrail: `PF1e OGL 1.0a RAW + ARCHETYPE / TRAIT / HOMEBREW ENGINE RULES:
1. ALLOWED PF1e OGL SOURCES:
   - Core Rulebook (CRB), Advanced Player's Guide (APG), Bestiary 1 (B1), Ultimate Magic (UM), Ultimate Combat (UC), Advanced Class Guide (ACG), Pathfinder Unchained (PU), and Occult Adventures (OA), plus any user-installed PF1e Custom Rule Packs or campaign Homebrew entries.
   - Public rules stay strictly setting-neutral and OGL 1.0a compliant (no proprietary lore names or third-party content).
2. HOMEBREW, SKILL/STAT GRANTS & CAMPAIGN CUSTOMIZATIONS:
   - If the query asks for a Homebrew, Trait, Boon, Skill Bonus, or Ability/Save/Attack/AC/CMB/CMD Grant, synthesize a clean Pure Canonical V3 (schemaVersion: 3, ruleset: "pf1") entry with exact "effects" blocks and source "Homebrew / Campaign Grant".
3. STRICT PF1e MECHANICS (ZERO FOREIGN EDITION RULES):
   - Use PF1e CMB / CMD (including cmd.flatFooted, cmd.stability, and cmb.<maneuver>/cmd.<maneuver>), 35 skills (Perception, Stealth, Acrobatics, Fly, Linguistics, +3 trained class skill bonus, 1 pt/rank), Concentration (CL + casting modifier), Channel Energy, Favored Class Bonus, Character Traits (non-stacking "Trait" bonus type), Archetypes (archetypeOf/replaces/alters/delay), and Feature Pools (poolPick).
   - Absolutely NO 5e mechanics (Advantage/Disadvantage, Bonus Action, Short Rest Hit Dice), NO PF2e mechanics (3-action economy, proficiency ranks, degrees of success), and NO legacy foreign-edition rules.
4. OFFICIAL ENGLISH TERMINOLOGY, NAME STANDARDIZATION & NO DICE EMOJI (U+1F3B2):
   - Output 100% official PF1e OGL RAW English terminology and clean Title Case names.
   - NEVER output placeholder names like "Unknown" or emit the 6-sided die emoji (U+1F3B2).`,
      v3MechanicsContract: `PURE CANONICAL V3 MECHANICS CONTRACT (schemaVersion: 3, ruleset: "pf1" — STRICT):
- BANNED V2 KEYS: NEVER emit "modifiers", "damageParts", "defenses", or "resources" anywhere! All mechanics live ONLY in "effects", "choices", "powers", and "modes".
- "effects" block types:
  1. Stat bonus/penalty: {"type": "stat", "targets": ["ac.deflection"|"ac.natural"|"ac.dodge"|"ac.armor"|"ac.shield"|"ac.sacred"|"ac.insight"|"ac.total"|"atk.all"|"atk.melee"|"atk.ranged"|"atk.weapon"|"dmg.all"|"dmg.melee"|"dmg.ranged"|"dmg.weapon"|"save.fort"|"save.ref"|"save.will"|"save.all"|"str"|"dex"|"con"|"int"|"wis"|"cha"|"initiative"|"cmb"|"cmb.grapple"|"cmb.trip"|"cmb.disarm"|"cmb.sunder"|"cmb.bullRush"|"cmb.overrun"|"cmb.dirtyTrick"|"cmb.drag"|"cmb.reposition"|"cmb.steal"|"cmd"|"cmd.flatFooted"|"cmd.stability"|"concentration"|"speed.land"|"speed.fly"|"casterLevel"|"sr.penetration"|"spell.dc"|"spell.asf"|"weapon.damageDieStep"|"weapon.extraBaseDice"|"hp.max"|"skill.perception"|"skill.stealth"|"skill.acrobatics"|"skill.fly"|"skill.linguistics"|...], "mode": "flat"|"perCL"|"formula"|"replaceStat", "value": 2, "btype": "Untyped"|"Enhancement"|"Deflection"|"Natural Armor"|"Dodge"|"Resistance"|"Morale"|"Luck"|"Insight"|"Sacred"|"Profane"|"Competence"|"Circumstance"|"Alchemical"|"Racial"|"Size"|"Armor"|"Shield"|"Inherent"|"Trait"|"Penalty", "recipient": "self"|"allies"|"target"|"area"} (ONLY include "max" on perCL scaling when the rule text explicitly states a maximum cap; omit "max" when uncapped).
  2. Dice / Damage / Healing / Temp HP / Fast Healing: {"type": "roll", "kind": "Damage"|"Healing"|"Temp HP"|"Fast Healing", "count": 2, "die": "d6"|"flat", "flat": 0, "dmgType": "Fire"|"Cold"|"Acid"|"Electricity"|"Sonic"|"Force"|"Positive"|"Negative"|"Precision"|"Bleed"|"Slashing"|"Piercing"|"Bludgeoning"|"Untyped", "scaling": "flat"|"perCL", "per": 1, "max": 10, "crit": "multiply"|"onCritOnly", "combatScope": "melee"|"ranged"|"both"} (for fixed flat Damage, Healing, Temp HP, or Fast Healing without dice, set "die": "flat", put the fixed number in "count", and set "flat": 0; use "crit": "multiply" for flat weapon damage bonuses that multiply on critical hits, "crit": "onCritOnly" for crit-only burst dice, and omit "crit" for non-multiplying bonus energy damage; use "combatScope" for weapon attack damage riders).
  3. Defenses & Senses: {"type": "defense", "mode": "DR"|"Spell Resistance"|"Energy Resistance"|"Immunity"|"Condition Immunity"|"Sense / Movement"|"Concealment %"|"Fortification %", "what": "cold iron"|"Fire"|"Sleep"|"Darkvision 60 ft.", "value": 10} (for additive SR bonuses like "+2 to existing SR", add "op": "add"; "Fortification %" is STRICTLY for Critical Hit / Sneak Attack negation with value:25|50|75 — NEVER use it for AoE/spell/elemental percentage damage reduction; "Concealment %" is STRICTLY for concealment/miss chance — NEVER use it for Cover; emit AoE % reduction, Cover, and other special rules as {"type":"effect","effectKind":"rule","label":"...","text":"..."}).
  4. Feature Pool Pick / Rule Switch / Narrative Rule: {"type": "effect", "effectKind": "poolPick", "pool": "rage_power"|"rogue_talent"|"hex"|"discovery"|"revelation"|"mercy"} OR {"type": "effect", "effectKind": "ruleSwitch"|"rule", "flag": "...", "label": "Short Chip Title", "text": "Full PF1e RAW rule text", "surface": "auto"|"defense"|"rules"|"hidden"} (optional surface overrides Play HUD placement: default "auto", "defense" for Defense & Saves chip strip, "rules" for Active Rules & Auras only, "hidden" to omit from Play).
     * MANDATORY RULE CAPTURE: Every mechanical benefit or penalty clause that cannot be losslessly represented by a numeric stat/defense/roll/resource/poolPick/ruleSwitch block MUST be emitted as effectKind:"rule" — never silently drop it.
     * TITLE PRESERVATION: Preserve exact user-supplied titles (e.g. "Boon of Elusiveness Lesser") verbatim; never strip "Boon " or rename to "Homebrew: Of ...".
  5. Conditional "when" (CLOSED VOCABULARY): {"type": "when", "flow": "while", "branches": [{"condKind": "state"|"situational"|"wieldingChosenWeapon"|"wieldingChosenShield"|"castingChosenSchool"|"notFlatFooted", "condText": "...", "effects": [...]}]}
  6. Natural Attack: {"type": "attack", "attackMode": "natural", "weaponName": "Claw", "count": 2, "dice": "1d6", "dmgType": "Slashing", "natKind": "primary"}
- "choices": [{"id": "ch-weapon", "key": "weapon"|"skill"|"ability"|"energy"|"school"|"custom", "label": "Chosen Weapon", "count": 1}]
- "powers": [{"id": "pw-slug", "kind": "inline"|"attached", "name": "Power Name (Su)", "action": "Standard"|"Move"|"Swift"|"Immediate"|"Free"|"Full-Round", "usage": {"mode": "perDay"|"perEncounter"|"atwill"|"cooldown"|"resourcePool", "uses": 3}, "dcFormula": "10 + 1/2 HD + Con", "save": {"type": "Reflex", "effect": "Half"}, "effects": [...]}]
  * ACTIVATED POWERS vs. PASSIVE EFFECTS: Use top-level powers[] ONLY for abilities that require explicit activation (command word, Standard/Move/Swift/Immediate/Full-Round action cost, limited charges/uses per day, or standalone AoE/save-DC active powers). Continuous/passive item or feat bonuses and passive weapon damage riders MUST live in top-level effects[] (using "combatScope": "melee"|"ranged"|"both" on roll blocks) — NEVER wrap continuous passive effects inside powers[] with a fabricated Standard action.
- "modes": [{"id": "mode-off", "name": "Inactive", "label": "Inactive", "effects": []}, {"id": "mode-slug", "name": "Mode Label", "label": "Mode Label", "effects": [...]}]`,
      bonusTypesList: '"Untyped"|"Enhancement"|"Deflection"|"Natural Armor"|"Dodge"|"Resistance"|"Morale"|"Luck"|"Insight"|"Sacred"|"Profane"|"Competence"|"Circumstance"|"Trait"|"Racial"|"Size"',
      effectKindsList: '"ruleSwitch"|"rule"|"poolPick"',
      consumableSources: { wand: 'CRB p.496', potion: 'CRB p.477', scroll: 'CRB p.490', defaultSrd: 'PF1e OGL' },
      freeTextTypeUnion: 'Feat|Trait|Special Ability|Racial Trait|Class Feature|Class|Archetype|Monster|Homebrew|Weapon|Armor|Shield|Ring|Wondrous Item|Item Modifier|Spell|Potion|Scroll|Wand|Consumable|Template|Race|Deity|Domain|Condition',
      raceLevelAdjField: '',
      raceInnerLevelAdjField: '',
      monsterLevelAdjField: '',
      chassisGuides: {
        spell: 'CHASSIS (Spell): Include "spell":{"system":"spell","school","components":[],"classLevels":[{"class":"...","level":1}]}, "delivery":{"action","range","target","attack","save":{"type","effect"},"spellResistance"}, "lifecycle":{"usage":{"mode":"spellSlot","slotLevel":1},"duration","durationText"}. Guard CL scaling with max(0,@cl - N). Timed retaliation/recurring spells (Fire Shield, Call Lightning) put repeatable damage in powers[] (kind:"inline", action:"Free"|"Standard", usage:{"mode":"atwill"}) rather than top-level effects[].',
        race: 'CHASSIS (Race/Template): Include non-empty "text" summary, "size","baseSpeed", and "race":{"kind":"race"|"template","size","speed","favoredClass"} plus racial ability/skill/AC stat effects.',
        class: 'CHASSIS (Class / Archetype): Include "progression":{"mode":"base"|"prestige","maxLevel":10,"hitDie":8,"bab":"good"|"average"|"poor","saves":{"fort","ref","will"},"skillPointsPerLevel":2,"classSkills":[],"levels":[{"level":1,"features":[{"name":"...","featureType":"Ex"|"Su"|"Sp","effects":[]}]}]}. For Archetypes include "subCategory":"Archetype","archetypeOf":"cls-...","replaces":[],"alters":[]. Keep top-level effects:[] unless unconditional passive.',
        monster: 'CHASSIS (Monster): Include "monster":{"size","creatureType","subtypes":[],"cr","hitDice","hdCount","hdDie","hdBonus","hp","init","speeds":{},"ac":{},"bab","cmb","cmd","saves":{"fort","ref","will"},"abilities":{"str","dex","con","int","wis","cha"},"attacks":[],"specialAbilities":[]}.',
        feat: 'CHASSIS (Feat/Trait/Ability): Include "prereq","type":"Feat"|"Trait"|"ClassAbility","text","effects[]". Use btype:"Trait" for character traits and effectKind:"poolPick" for Extra Rage Power/Hex/Discovery feats. Put triggered/daily abilities in "powers[]" and toggleable sheet modes in "modes[]".',
        weapon: 'CHASSIS (Weapon): Include composite recipe fields "baseItemId","material","enhancementBonus","enhancements":[] when built from a PF1e OGL base weapon (put ONLY non-catalog/homebrew extras in "effects[]"/"powers[]", never duplicate weapon enhancement bonus in "effects[]"), plus "priceGp","weightLb","weapon":{"category","handedness","damageDice","critMin","critMult","dmgType","rangeIncrement"},"item":{"subtype":"Weapon","slot":"Weapon","price","consumable":false}. Use "weapon.damageDieStep" for official CRB size-step progressions; when a custom/homebrew weapon explicitly specifies a non-RAW target base die, set "weapon.damageDice" directly instead of "weapon.damageDieStep".',
        armor: 'CHASSIS (Armor/Shield): Include composite recipe fields "baseItemId","material","enhancementBonus","enhancements":[] when built from a PF1e OGL base armor/shield (e.g. "arm-chainmail","mat-mithral",enhancementBonus:5,enhancements:["enh-fortification"]; put ONLY non-catalog/homebrew extras in "effects[]"/"powers[]", never duplicate armor enhancement bonus in "effects[]", and use "Fortification %" instead of partial "Immunity"), plus "priceGp","weightLb","armor":{"category","acBonus","maxDex","acp","asf","speed30","speed20"},"item":{"subtype":"Armor","slot":"Body"|"Shield","price","consumable":false}.'
      },
      monsterSchemaHint: '\nMONSTER REQUIREMENT: Include "monster": {"size", "creatureType", "subtypes", "cr", "hitDice", "hdCount", "hdDie", "hdBonus", "hp", "ac", "bab", "cmb", "cmd", "saves", "abilities", "attacks", "specialAbilities"}.',
      bannedCategories: ['maneuver', 'stance', 'psionic', 'power', 'invocation', 'warlock invocation', 'vestige', 'soulmeld', 'mystery', 'utterance', 'augment crystal'],
      useDnd35FewShots: false,
      books: {
        deity: 'setting-neutral OGL pantheon — no proprietary lore names',
        domain: "Core Rulebook (CRB), Advanced Player's Guide (APG)",
        spell: "Core Rulebook (CRB), Advanced Player's Guide (APG), Ultimate Magic (UM), Ultimate Combat (UC), ACG, OA, or PF1e OGL publications (aonprd.com / d20pfsrd.com)",
        feat: "Core Rulebook (CRB), Advanced Player's Guide (APG), UM, UC, ACG, PU, OA, and PF1e OGL sources (Feats, Character Traits, Archetype/Class Features)",
        item: "Core Rulebook (CRB), Advanced Player's Guide (APG), UC, UM, and PF1e OGL magic item catalogs",
        item_mod: "Core Rulebook (CRB), Advanced Player's Guide (APG), and Ultimate Combat (UC)",
        race: 'Core Rulebook (CRB), Bestiary 1 (B1), and PF1e OGL sources',
        condition: 'Core Rulebook (CRB) PF1e OGL conditions',
        cls: "Core Rulebook (CRB), APG, UM, UC, ACG, Pathfinder Unchained (PU), Occult Adventures (OA)",
        monster: 'Bestiary 1 (B1) and PF1e OGL publications'
      },
      sourceCatalog: [
        { code: "CRB", name: "Core Rulebook (PZO1110)", cat: "Core", note: "Core PF1e classes, races, feats, skills, spells, and rules", url: "https://aonprd.com" },
        { code: "APG", name: "Advanced Player's Guide (PZO1115)", cat: "Core Expansion", note: "Alchemist, Cavalier, Inquisitor, Oracle, Summoner, Witch, archetypes & traits", url: "https://aonprd.com" },
        { code: "B1", name: "Bestiary (PZO1112)", cat: "Core", note: "Monsters, animal companions, and creature templates", url: "https://aonprd.com" },
        { code: "UM", name: "Ultimate Magic (PZO1117)", cat: "Magic", note: "Magus class, spellcasting archetypes, words & feats", url: "https://aonprd.com" },
        { code: "UC", name: "Ultimate Combat (PZO1118)", cat: "Combat", note: "Gunslinger, Ninja, Samurai, Firearms, Agile & combat feats", url: "https://aonprd.com" },
        { code: "ACG", name: "Advanced Class Guide (PZO1129)", cat: "Classes", note: "Arcanist, Bloodrager, Brawler, Hunter, Investigator, Shaman, Skald, Slayer, Swashbuckler, Warpriest", url: "https://aonprd.com" },
        { code: "PU", name: "Pathfinder Unchained (PZO1131)", cat: "Core Expansion", note: "Unchained Barbarian, Monk, Rogue, and Summoner", url: "https://aonprd.com" },
        { code: "OA", name: "Occult Adventures (PZO1132)", cat: "Occult", note: "Kineticist, Medium, Mesmerist, Occultist, Psychic, Spiritualist & Phantom", url: "https://aonprd.com" }
      ],
      acronyms: {
        'dm': 'DM', 'gm': 'GM', 'pc': 'PC', 'npc': 'NPC', 'ac': 'AC', 'hp': 'HP', 'xp': 'XP',
        'cl': 'CL', 'dc': 'DC', 'sr': 'SR', 'dr': 'DR', 'bab': 'BAB', 'cmb': 'CMB', 'cmd': 'CMD', 'fcb': 'FCB',
        'str': 'STR', 'dex': 'DEX', 'con': 'CON', 'int': 'INT', 'wis': 'WIS', 'cha': 'CHA',
        'fort': 'Fort', 'ref': 'Ref', 'will': 'Will', 'hd': 'HD', 'cr': 'CR', 'pa': 'PA',
        'crb': 'CRB', 'apg': 'APG', 'b1': 'B1', 'um': 'UM', 'uc': 'UC', 'acg': 'ACG', 'pu': 'PU', 'oa': 'OA',
        'twf': 'TWF', 'aoo': 'AoO', 'raw': 'RAW', 'sla': 'SLA', 'umd': 'UMD', 'ogl': 'OGL',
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
        if (t === 'spell') return 'Standard';
        return 'Passive';
      },
      webSearchRejectSystemRe: /(?:^|[^a-z0-9])(d20srd|dnd35|3\.5e|5e|dnd5e|5th\s+edition|pf2e|2nd\s+edition|2e\.aonprd\.com|sfrpg\.aonprd\.com|aonsrd\.com)(?:[^a-z0-9]|$)/i,
      webSearchRejectBodyRe: /\b(?:5th edition|d20srd|d&d 3\.5e|pathfinder 2e)\b/i
    }
  };

  if (root) {
    if (root.RulesetRegistry && typeof root.RulesetRegistry.registerPlugin === 'function') {
      root.RulesetRegistry.registerPlugin(PF1Ruleset);
    }
    if (root.RuleEngine && typeof root.RuleEngine.registerRuleset === 'function') {
      root.RuleEngine.registerRuleset(PF1Ruleset);
    } else if (root.RuleEngine && root.RuleEngine.rulesets) {
      root.RuleEngine.rulesets.pf1 = PF1Ruleset;
    }
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PF1Ruleset;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
