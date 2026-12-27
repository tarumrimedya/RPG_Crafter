#!/usr/bin/env node
'use strict';

/**
 * Pure Canonical V3 Wave 1 Mechanics Pack for PF1e Core + APG (`tools/pf1_wave1_mechanics.js`).
 * Consumed by both `tools/build_pf1_srd.js` and the idempotent in-place corpus updater so
 * generator source and `database/pf1/srd_classes_races.json` never drift.
 * 100% OGL 1.0a English — zero Paizo PI.
 */

const WAVE1_CAB_PATCHES = {
  // --- Barbarian ---
  'cab-fast-movement': {
    effects: [{
      id: 'cab-fm-when', type: 'when', flow: 'while',
      branches: [{
        id: 'cab-fm-br', condKind: 'state', condText: 'notHeavyArmor & notHeavyLoad',
        effects: [{ id: 'cab-fm-spd', type: 'stat', targets: ['speed.land'], mode: 'flat', value: 10, btype: 'Untyped' }]
      }]
    }]
  },
  'cab-damage-reduction': {
    effects: [{ id: 'cab-barb-dr', type: 'defense', defKind: 'dr', value: 'max(0, floor((@classLevel - 4) / 3))', bypass: '-' }]
  },
  'cab-uncanny-dodge': {
    effects: [{ id: 'cab-ud-flag', type: 'defense', mode: 'State Flag', flag: 'uncannyDodge', what: 'Retain DEX bonus to AC when flat-footed or struck by an invisible attacker', text: 'Uncanny Dodge: Retain DEX to AC when Flat-Footed' }]
  },
  'cab-improved-uncanny-dodge': {
    effects: [{ id: 'cab-iud-flag', type: 'defense', mode: 'State Flag', flag: 'improvedUncannyDodge', what: 'Cannot be flanked except by a rogue at least 4 levels higher', text: 'Improved Uncanny Dodge: Cannot be flanked' }]
  },
  'cab-trap-sense': {
    modes: [{
      id: 'trap-sense-active', label: 'Trap Sense (vs. Traps)', name: 'Trap Sense', combatScope: 'both', actionType: 'free',
      effects: [
        { id: 'cab-ts-ref', type: 'stat', targets: ['save.ref'], mode: 'formula', formula: 'floor(@classLevel / 3)', btype: 'Untyped' },
        { id: 'cab-ts-ac', type: 'stat', targets: ['ac.dodge'], mode: 'formula', formula: 'floor(@classLevel / 3)', btype: 'Dodge' }
      ]
    }]
  },

  // --- Bard ---
  'cab-bardic-performance': {
    effects: [{ id: 'res-bardic-perf', type: 'resource', name: 'Bardic Performance', resMode: 'spend', poolKind: 'daily', maxFormula: 'max(1, 4 + @chaMod + 2 * (@classLevel - 1))', per: 'day' }]
  },
  'cab-inspire-courage': {
    modes: [{
      id: 'inspire-courage', label: 'Inspire Courage', name: 'Inspire Courage', combatScope: 'both', actionType: 'standard',
      effects: [
        { id: 'cab-ic-atk', type: 'stat', targets: ['atk.all', 'dmg.weapon'], mode: 'formula', formula: '1 + floor((@classLevel + 1) / 6)', btype: 'Competence' },
        { id: 'cab-ic-will', type: 'stat', targets: ['save.will'], mode: 'formula', formula: '1 + floor((@classLevel + 1) / 6)', btype: 'Morale', condition: 'vs. charm and fear' }
      ]
    }]
  },
  'cab-inspire-competence': {
    modes: [{
      id: 'inspire-competence', label: 'Inspire Competence', name: 'Inspire Competence', combatScope: 'both', actionType: 'standard',
      effects: [{ id: 'cab-icomp-sk', type: 'stat', targets: ['skill.all'], mode: 'formula', formula: '2 + floor((@classLevel - 3) / 4)', btype: 'Competence' }]
    }]
  },
  'cab-inspire-greatness': {
    modes: [{
      id: 'inspire-greatness', label: 'Inspire Greatness', name: 'Inspire Greatness', combatScope: 'both', actionType: 'standard',
      effects: [
        { id: 'cab-ig-atk', type: 'stat', targets: ['atk.all'], mode: 'flat', value: 2, btype: 'Competence' },
        { id: 'cab-ig-fort', type: 'stat', targets: ['save.fort'], mode: 'flat', value: 1, btype: 'Competence' }
      ]
    }]
  },
  'cab-inspire-heroics': {
    modes: [{
      id: 'inspire-heroics', label: 'Inspire Heroics', name: 'Inspire Heroics', combatScope: 'both', actionType: 'standard',
      effects: [
        { id: 'cab-ih-save', type: 'stat', targets: ['save.all'], mode: 'flat', value: 4, btype: 'Morale' },
        { id: 'cab-ih-ac', type: 'stat', targets: ['ac.dodge'], mode: 'flat', value: 4, btype: 'Dodge' }
      ]
    }]
  },

  // --- Cleric ---
  'cab-channel-energy': {
    effects: [{ id: 'res-channel-energy', type: 'resource', name: 'Channel Energy', resMode: 'spend', poolKind: 'daily', maxFormula: 'max(1, 3 + @chaMod)', per: 'day' }]
  },

  // --- Druid ---
  'cab-wild-shape': {
    effects: [{ id: 'res-wild-shape', type: 'resource', name: 'Wild Shape', resMode: 'spend', poolKind: 'daily', maxFormula: 'max(1, floor((@classLevel - 2) / 2))', per: 'day' }]
  },
  'cab-venom-immunity': {
    effects: [{ id: 'cab-vi-imm', type: 'defense', defKind: 'immunity', immuneTo: 'poison', what: 'Poison' }]
  },

  // --- Fighter ---
  'cab-bravery': {
    modes: [{
      id: 'bravery-fear', label: 'Bravery (vs. Fear)', name: 'Bravery', combatScope: 'both', actionType: 'free',
      effects: [{ id: 'cab-brav-will', type: 'stat', targets: ['save.will'], mode: 'formula', formula: '1 + floor((@classLevel - 2) / 4)', btype: 'Untyped' }]
    }]
  },
  'cab-weapon-training': {
    modes: [{
      id: 'weapon-training-active', label: 'Weapon Training (Trained Group)', name: 'Weapon Training', combatScope: 'both', actionType: 'free',
      effects: [{ id: 'cab-wt-ad', type: 'stat', targets: ['atk.weapon', 'dmg.weapon'], mode: 'formula', formula: '1 + floor((@classLevel - 5) / 4)', btype: 'Untyped' }]
    }]
  },
  'cab-armor-mastery': {
    effects: [{ id: 'cab-am-dr', type: 'defense', defKind: 'dr', value: 5, bypass: '-' }]
  },

  // --- Monk ---
  'cab-ac-bonus-mnk': {
    modes: [{
      id: 'monk-ac-unarmored', label: 'Monk AC Bonus (Unarmored)', name: 'AC Bonus', combatScope: 'both', actionType: 'free',
      effects: [{ id: 'cab-mnk-ac', type: 'stat', targets: ['ac.dodge'], mode: 'formula', formula: 'max(0, @wisMod) + floor(@classLevel / 4)', btype: 'Untyped' }]
    }]
  },
  'cab-fast-movement-mnk': {
    modes: [{
      id: 'monk-fast-movement', label: 'Monk Fast Movement (Unarmored)', name: 'Fast Movement', combatScope: 'both', actionType: 'free',
      effects: [{ id: 'cab-mnk-spd', type: 'stat', targets: ['speed.land'], mode: 'formula', formula: '10 * floor(@classLevel / 3)', btype: 'Enhancement' }]
    }]
  },
  'cab-diamond-soul': {
    effects: [{ id: 'cab-ds-sr', type: 'stat', targets: ['sr'], mode: 'formula', formula: '10 + @classLevel', btype: 'Inherent' }]
  },
  'cab-diamond-body': {
    effects: [{ id: 'cab-db-imm', type: 'defense', defKind: 'immunity', immuneTo: 'poison', what: 'Poison' }]
  },
  'cab-purity-of-body': {
    effects: [{ id: 'cab-pob-imm', type: 'defense', defKind: 'immunity', immuneTo: 'disease', what: 'Disease' }]
  },

  // --- Paladin & Antipaladin ---
  'cab-smite-evil': {
    effects: [{ id: 'res-smite-evil', type: 'resource', name: 'Smite Evil', resMode: 'spend', poolKind: 'daily', maxFormula: '1 + floor((@classLevel - 1) / 3)', per: 'day' }],
    modes: [{
      id: 'smite-evil', label: 'Smite Evil', name: 'Smite Evil', combatScope: 'both', actionType: 'swift',
      effects: [
        { id: 'cab-se-atk', type: 'stat', targets: ['atk.all'], mode: 'formula', formula: 'max(0, @chaMod)', btype: 'Untyped' },
        { id: 'cab-se-dmg', type: 'stat', targets: ['dmg.all'], mode: 'formula', formula: '@classLevel', btype: 'Untyped' },
        { id: 'cab-se-ac', type: 'stat', targets: ['ac.deflection'], mode: 'formula', formula: 'max(0, @chaMod)', btype: 'Deflection' }
      ]
    }]
  },
  'cab-lay-on-hands': {
    effects: [{ id: 'res-lay-on-hands', type: 'resource', name: 'Lay on Hands', resMode: 'spend', poolKind: 'daily', maxFormula: 'max(1, floor(@classLevel / 2) + @chaMod)', per: 'day' }]
  },
  'cab-aura-of-courage': {
    effects: [{ id: 'cab-aoc-imm', type: 'defense', defKind: 'immunity', immuneTo: 'fear', what: 'Fear' }]
  },
  'cab-aura-of-resolve': {
    effects: [{ id: 'cab-aor-imm', type: 'defense', defKind: 'immunity', immuneTo: 'charm', what: 'Charm' }]
  },
  'cab-smite-good': {
    effects: [{ id: 'res-smite-good', type: 'resource', name: 'Smite Good', resMode: 'spend', poolKind: 'daily', maxFormula: '1 + floor((@classLevel - 1) / 3)', per: 'day' }],
    modes: [{
      id: 'smite-good', label: 'Smite Good', name: 'Smite Good', combatScope: 'both', actionType: 'swift',
      effects: [
        { id: 'cab-sg-atk', type: 'stat', targets: ['atk.all'], mode: 'formula', formula: 'max(0, @chaMod)', btype: 'Untyped' },
        { id: 'cab-sg-dmg', type: 'stat', targets: ['dmg.all'], mode: 'formula', formula: '@classLevel', btype: 'Untyped' },
        { id: 'cab-sg-ac', type: 'stat', targets: ['ac.deflection'], mode: 'formula', formula: 'max(0, @chaMod)', btype: 'Deflection' }
      ]
    }]
  },
  'cab-touch-of-corruption': {
    effects: [{ id: 'res-touch-corruption', type: 'resource', name: 'Touch of Corruption', resMode: 'spend', poolKind: 'daily', maxFormula: 'max(1, floor(@classLevel / 2) + @chaMod)', per: 'day' }]
  },

  // --- Ranger ---
  'cab-favored-enemy': {
    modes: [{
      id: 'favored-enemy-primary', label: 'Favored Enemy (Primary)', name: 'Favored Enemy', combatScope: 'both', actionType: 'free',
      effects: [{ id: 'cab-fe-ad', type: 'stat', targets: ['atk.all', 'dmg.all'], mode: 'formula', formula: '2 * (1 + floor(@classLevel / 5))', btype: 'Untyped' }]
    }]
  },
  'cab-quarry': {
    modes: [{
      id: 'quarry-target', label: 'Quarry (Designated Target)', name: 'Quarry', combatScope: 'both', actionType: 'standard',
      effects: [{ id: 'cab-qry-atk', type: 'stat', targets: ['atk.all'], mode: 'flat', value: 2, btype: 'Insight' }]
    }]
  },

  // --- Rogue ---
  'cab-sneak-attack': {
    effects: [{
      id: 'ef-sa-when', type: 'when', flow: 'while',
      branches: [{
        id: 'br-sa-1', condKind: 'state', condText: 'sneakAttack',
        effects: [{ id: 'ef-sa-roll', type: 'roll', kind: 'Damage', dice: 'ceil(@classLevel / 2)d6', dmgType: 'Precision', crit: 'normal', multiplyOnCrit: false, source: 'Sneak Attack', scaling: 'formula' }]
      }]
    }]
  },
  'cab-evasion': {
    effects: [{ id: 'ef-evasion', type: 'defense', mode: 'State Flag', flag: 'evasion', what: 'Reflex Half -> No Damage in Light or No Armor', text: 'Evasion: Reflex Half -> No Damage (Light/No Armor)' }]
  },
  'cab-improved-evasion': {
    effects: [{ id: 'ef-imp-evasion', type: 'defense', mode: 'State Flag', flag: 'improvedEvasion', what: 'Reflex Half -> No Damage on Success, Half on Failure', text: 'Improved Evasion: Half Damage even on Failed Reflex Save' }]
  },
  'cab-trapfinding': {
    modes: [{
      id: 'trapfinding-traps', label: 'Trapfinding (vs. Traps)', name: 'Trapfinding', combatScope: 'both', actionType: 'free',
      effects: [{ id: 'cab-tf-sk', type: 'stat', targets: ['skill.perception', 'skill.disable_device'], mode: 'formula', formula: 'max(1, floor(@classLevel / 2))', btype: 'Untyped' }]
    }]
  },

  // --- Alchemist ---
  'cab-bomb': {
    effects: [{ id: 'res-bombs', type: 'resource', name: 'Alchemist Bombs', resMode: 'spend', poolKind: 'daily', maxFormula: 'max(1, @classLevel + @intMod)', per: 'day' }]
  },
  'cab-poison-immunity': {
    effects: [{ id: 'cab-pi-imm', type: 'defense', defKind: 'immunity', immuneTo: 'poison', what: 'Poison' }]
  },

  // --- Cavalier ---
  'cab-challenge-cav': {
    effects: [{ id: 'res-challenge', type: 'resource', name: 'Challenge', resMode: 'spend', poolKind: 'daily', maxFormula: '1 + floor((@classLevel - 1) / 3)', per: 'day' }],
    modes: [{
      id: 'challenge-active', label: 'Challenge (Target)', name: 'Challenge', combatScope: 'melee', actionType: 'swift',
      effects: [
        { id: 'cab-ch-dmg', type: 'stat', targets: ['dmg.melee'], mode: 'formula', formula: '@classLevel', btype: 'Untyped' },
        { id: 'cab-ch-ac', type: 'stat', targets: ['ac.total'], mode: 'flat', value: -2, btype: 'Untyped' }
      ]
    }]
  },
  'cab-banner': {
    modes: [{
      id: 'banner-aura', label: 'Cavalier Banner Aura', name: 'Banner', combatScope: 'both', actionType: 'free',
      effects: [
        { id: 'cab-ban-atk', type: 'stat', targets: ['atk.all'], mode: 'formula', formula: '1 + floor(@classLevel / 5)', btype: 'Morale' },
        { id: 'cab-ban-will', type: 'stat', targets: ['save.will'], mode: 'formula', formula: '2 + floor(@classLevel / 5)', btype: 'Morale' }
      ]
    }]
  },

  // --- Inquisitor ---
  'cab-cunning-initiative': {
    effects: [{ id: 'cab-ci-init', type: 'stat', targets: ['initiative'], mode: 'formula', formula: '@wisMod', btype: 'Untyped' }]
  },
  'cab-stern-gaze': {
    effects: [{ id: 'cab-sg-sk', type: 'stat', targets: ['skill.intimidate', 'skill.sense_motive'], mode: 'formula', formula: 'max(1, floor(@classLevel / 2))', btype: 'Morale' }]
  },
  'cab-greater-bane': {
    modes: [{
      id: 'greater-bane', label: 'Greater Bane Weapon', name: 'Greater Bane', combatScope: 'both', actionType: 'swift',
      effects: [{ id: 'cab-gbane-ov', type: 'carrier', carrierMode: 'weaponOverlay', enhancementBonus: 2, weaponScope: 'active', maxTotalEnhancement: 5, allowExceedMax: true, qualities: ['Greater Bane'], conditionalNote: 'vs. designated foe' }]
    }]
  },

  // --- Summoner ---
  'cab-shield-ally': {
    modes: [{
      id: 'shield-ally', label: 'Shield Ally (Adjacent to Eidolon)', name: 'Shield Ally', combatScope: 'both', actionType: 'free',
      effects: [
        { id: 'cab-sa-ac', type: 'stat', targets: ['ac.shield'], mode: 'flat', value: 2, btype: 'Shield' },
        { id: 'cab-sa-sv', type: 'stat', targets: ['save.all'], mode: 'flat', value: 2, btype: 'Circumstance' }
      ]
    }]
  },
  'cab-greater-shield-ally': {
    modes: [{
      id: 'greater-shield-ally', label: 'Greater Shield Ally (Replaces Shield Ally)', name: 'Greater Shield Ally', combatScope: 'both', actionType: 'free',
      effects: [
        { id: 'cab-gsa-ac', type: 'stat', targets: ['ac.shield'], mode: 'flat', value: 4, btype: 'Shield' },
        { id: 'cab-gsa-sv', type: 'stat', targets: ['save.all'], mode: 'flat', value: 4, btype: 'Circumstance' }
      ]
    }]
  }
};

const ARCHETYPE_PARENT_CLASS = {
  'Invulnerable Rager': 'Barbarian',
  'Scout': 'Rogue',
  'Two-Handed Fighter': 'Fighter',
  'Urban Ranger': 'Ranger',
  'Weapon Master': 'Fighter'
};

function makeArchFeature(id, name, className, level, abilityType, desc, extra) {
  const sourceClass = ARCHETYPE_PARENT_CLASS[className] || className;
  return Object.assign({
    schemaVersion: 3,
    ruleset: 'pf1',
    id,
    blueprint: 'feat',
    name,
    type: 'ClassAbility',
    category: 'Archetype Feature',
    source: 'PF1e APG (PZO1115)',
    sourceClass,
    featKind: 'classAbility',
    abilityType,
    associations: [[className, level]],
    effects: [],
    shortDescription: desc,
    text: desc
  }, extra || {});
}

const WAVE1_ARCHETYPE_FEATURES = [
  makeArchFeature(
    'cab-arch-invulnerability', 'Invulnerability', 'Invulnerable Rager', 2, 'ex',
    'At 2nd level, an invulnerable rager learns to shrug off deadly blows, gaining DR/- equal to half her barbarian level (minimum 1).',
    { effects: [{ id: 'cab-ir-dr', type: 'defense', defKind: 'dr', value: 'max(1, floor(@classLevel / 2))', bypass: '-' }] }
  ),
  makeArchFeature(
    'cab-arch-extreme-endurance', 'Extreme Endurance', 'Invulnerable Rager', 3, 'ex',
    'At 3rd level, an invulnerable rager gains the benefits of endure elements. At 6th level, she gains resistance to cold (or fire) equal to 1 per 3 barbarian levels beyond 3rd.',
    { effects: [{ id: 'cab-ir-ee', type: 'defense', defKind: 'resistance', element: 'cold', value: 'max(0, floor((@classLevel - 3) / 3))' }] }
  ),
  makeArchFeature(
    'cab-arch-scouts-charge', "Scout's Charge", 'Scout', 4, 'ex',
    'Whenever a scout makes a charge attack, she deals sneak attack damage as if the target were flat-footed.',
    {
      modes: [{
        id: 'scouts-charge', label: "Scout's Charge (Auto Sneak Attack)", name: "Scout's Charge", combatScope: 'melee', actionType: 'free',
        effects: [{ id: 'cab-sc-sa', type: 'roll', kind: 'Damage', dice: 'ceil(@classLevel / 2)d6', dmgType: 'Precision', crit: 'normal', multiplyOnCrit: false, source: "Scout's Charge", scaling: 'formula' }]
      }]
    }
  ),
  makeArchFeature(
    'cab-arch-skirmisher', 'Skirmisher', 'Scout', 8, 'ex',
    'Whenever a scout moves more than 10 feet in a round and makes an attack action, the attack deals sneak attack damage.',
    {
      modes: [{
        id: 'scout-skirmisher', label: 'Skirmisher (Moved 10+ ft. Sneak Attack)', name: 'Skirmisher', combatScope: 'both', actionType: 'free',
        effects: [{ id: 'cab-sk-sa', type: 'roll', kind: 'Damage', dice: 'ceil(@classLevel / 2)d6', dmgType: 'Precision', crit: 'normal', multiplyOnCrit: false, source: 'Skirmisher', scaling: 'formula' }]
      }]
    }
  ),
  makeArchFeature(
    'cab-arch-shattering-strike', 'Shattering Strike', 'Two-Handed Fighter', 2, 'ex',
    'Gains a +1 bonus to CMB and CMD on sunder attempts and on damage rolls against objects, increasing by +1 every 4 levels beyond 2nd.',
    {
      modes: [{
        id: 'shattering-strike', label: 'Shattering Strike (Sunder / Objects)', name: 'Shattering Strike', combatScope: 'melee', actionType: 'free',
        effects: [{ id: 'cab-shat-cmb', type: 'stat', targets: ['cmb'], mode: 'formula', formula: '1 + floor((@classLevel - 2) / 4)', btype: 'Untyped' }]
      }]
    }
  ),
  makeArchFeature(
    'cab-arch-overhand-chop', 'Overhand Chop', 'Two-Handed Fighter', 3, 'ex',
    'When making a single attack with a two-handed weapon, add double Strength bonus to damage instead of 1.5x.',
    {
      modes: [{
        id: 'overhand-chop', label: 'Overhand Chop (2x STR Single 2H Attack)', name: 'Overhand Chop', combatScope: 'melee', actionType: 'free',
        effects: [{ id: 'cab-oc-dmg', type: 'stat', targets: ['dmg.melee'], mode: 'formula', formula: 'max(0, floor(@strMod / 2))', btype: 'Untyped' }]
      }]
    }
  ),
  makeArchFeature(
    'cab-arch-backswing', 'Backswing', 'Two-Handed Fighter', 7, 'ex',
    'When making a full attack with a two-handed weapon, add double Strength bonus on all attacks after the first.',
    {
      modes: [{
        id: 'backswing', label: 'Backswing (2x STR Iterative Attacks)', name: 'Backswing', combatScope: 'melee', actionType: 'free',
        effects: [{ id: 'cab-bs-dmg', type: 'stat', targets: ['dmg.melee'], mode: 'formula', formula: 'max(0, floor(@strMod / 2))', btype: 'Untyped' }]
      }]
    }
  ),
  makeArchFeature(
    'cab-arch-piledriver', 'Piledriver', 'Two-Handed Fighter', 11, 'ex',
    'As a standard action, make a single melee attack with a two-handed weapon. If it hits, attempt a free bull rush or trip combat maneuver against the target without provoking attacks of opportunity.'
  ),
  makeArchFeature(
    'cab-arch-greater-power-attack', 'Greater Power Attack', 'Two-Handed Fighter', 15, 'ex',
    'When using Power Attack with a two-handed melee weapon, the bonus damage from Power Attack is doubled (+100%) instead of increased by half.'
  ),
  makeArchFeature(
    'cab-arch-devastating-blow', 'Devastating Blow', 'Two-Handed Fighter', 19, 'ex',
    'As a standard action, make a single melee attack with a two-handed weapon at a -5 penalty; if it hits, it is treated as a critical threat.'
  ),
  makeArchFeature(
    'cab-arch-favored-community', 'Favored Community', 'Urban Ranger', 3, 'ex',
    'Gains +2 bonus on Initiative checks and Knowledge (local), Perception, Stealth, and Survival checks inside a chosen settlement, increasing by +2 every 5 levels.',
    {
      modes: [{
        id: 'favored-community', label: 'Favored Community (In Chosen City)', name: 'Favored Community', combatScope: 'both', actionType: 'free',
        effects: [{ id: 'cab-fc-init', type: 'stat', targets: ['initiative'], mode: 'formula', formula: '2 * (1 + floor((@classLevel - 3) / 5))', btype: 'Untyped' }]
      }]
    }
  ),
  makeArchFeature(
    'cab-arch-push-through', 'Push Through', 'Urban Ranger', 8, 'ex',
    'Can move through difficult terrain and crowded areas at normal speed without penalty.'
  ),
  makeArchFeature(
    'cab-arch-weapon-guard', 'Weapon Guard', 'Weapon Master', 2, 'ex',
    'Gains a +1 bonus to CMD against disarm and sunder attempts with the chosen weapon, plus +1 on saves against effects targeting that weapon, increasing by +1 every 4 levels.',
    {
      modes: [{
        id: 'weapon-guard', label: 'Weapon Guard (vs. Disarm/Sunder)', name: 'Weapon Guard', combatScope: 'melee', actionType: 'free',
        effects: [{ id: 'cab-wg-cmd', type: 'stat', targets: ['cmd'], mode: 'formula', formula: '1 + floor((@classLevel - 2) / 4)', btype: 'Untyped' }]
      }]
    }
  ),
  makeArchFeature(
    'cab-arch-reliable-strike', 'Reliable Strike', 'Weapon Master', 5, 'ex',
    'Once per day (plus additional uses every 5 levels), reroll an attack roll, critical confirmation, miss chance, or damage roll with the chosen weapon.',
    { effects: [{ id: 'res-reliable-strike', type: 'resource', name: 'Reliable Strike', resMode: 'spend', poolKind: 'daily', maxFormula: '1 + floor((@classLevel - 5) / 5)', per: 'day' }] }
  ),
  makeArchFeature(
    'cab-arch-weapon-master-training', 'Weapon Training (Weapon Master)', 'Weapon Master', 3, 'ex',
    'Gains a +1 bonus on attack and damage rolls with the chosen weapon, increasing by +1 at 7th, 11th, 15th, and 19th level.',
    {
      modes: [{
        id: 'wm-weapon-training-active', label: 'Weapon Training (Chosen Weapon)', name: 'Weapon Training', combatScope: 'both', actionType: 'free',
        effects: [{ id: 'cab-wmt-ad', type: 'stat', targets: ['atk.weapon', 'dmg.weapon'], mode: 'formula', formula: '1 + floor((@classLevel - 3) / 4)', btype: 'Untyped' }]
      }]
    }
  ),
  makeArchFeature(
    'cab-arch-mirror-move', 'Mirror Move', 'Weapon Master', 9, 'ex',
    'Gains a +2 insight bonus to AC and CMB against attacks and combat maneuvers made by an opponent wielding the same type of weapon.'
  ),
  makeArchFeature(
    'cab-arch-deadly-critical', 'Deadly Critical', 'Weapon Master', 13, 'ex',
    'When confirming a critical hit with the chosen weapon, increase the critical multiplier by +1 once per day (increasing every 3 levels).'
  ),
  makeArchFeature(
    'cab-arch-critical-specialist', 'Critical Specialist', 'Weapon Master', 17, 'ex',
    'The save DCs of critical feats applied with the chosen weapon increase by +4.'
  ),
  makeArchFeature(
    'cab-arch-weapon-mastery', 'Weapon Mastery (Weapon Master)', 'Weapon Master', 20, 'ex',
    'All critical threats with the chosen weapon automatically confirm, and the critical multiplier increases by +1.'
  )
];

const WAVE1_ARCHETYPE_PROGRESSIONS = {
  'arch-invulnerable-rager': {
    levels: [
      { level: 2, features: [{ refId: 'cab-arch-invulnerability', name: 'Invulnerability' }] },
      { level: 3, features: [{ refId: 'cab-arch-extreme-endurance', name: 'Extreme Endurance' }] }
    ]
  },
  'arch-scout': {
    levels: [
      { level: 4, features: [{ refId: 'cab-arch-scouts-charge', name: "Scout's Charge" }] },
      { level: 8, features: [{ refId: 'cab-arch-skirmisher', name: 'Skirmisher' }] }
    ]
  },
  'arch-two-handed-fighter': {
    levels: [
      { level: 2, features: [{ refId: 'cab-arch-shattering-strike', name: 'Shattering Strike' }] },
      { level: 3, features: [{ refId: 'cab-arch-overhand-chop', name: 'Overhand Chop' }] },
      { level: 7, features: [{ refId: 'cab-arch-backswing', name: 'Backswing' }] },
      { level: 11, features: [{ refId: 'cab-arch-piledriver', name: 'Piledriver' }] },
      { level: 15, features: [{ refId: 'cab-arch-greater-power-attack', name: 'Greater Power Attack' }] },
      { level: 19, features: [{ refId: 'cab-arch-devastating-blow', name: 'Devastating Blow' }] }
    ]
  },
  'arch-urban-ranger': {
    levels: [
      { level: 1, features: [{ refId: 'cab-trapfinding', name: 'Trapfinding' }] },
      { level: 3, features: [{ refId: 'cab-arch-favored-community', name: 'Favored Community' }] },
      { level: 8, features: [{ refId: 'cab-arch-push-through', name: 'Push Through' }] }
    ]
  },
  'arch-weapon-master': {
    levels: [
      { level: 2, features: [{ refId: 'cab-arch-weapon-guard', name: 'Weapon Guard' }] },
      { level: 3, features: [{ refId: 'cab-arch-weapon-master-training', name: 'Weapon Training (Weapon Master)' }] },
      { level: 5, features: [{ refId: 'cab-arch-reliable-strike', name: 'Reliable Strike' }] },
      { level: 9, features: [{ refId: 'cab-arch-mirror-move', name: 'Mirror Move' }] },
      { level: 13, features: [{ refId: 'cab-arch-deadly-critical', name: 'Deadly Critical' }] },
      { level: 17, features: [{ refId: 'cab-arch-critical-specialist', name: 'Critical Specialist' }] },
      { level: 20, features: [{ refId: 'cab-arch-weapon-mastery', name: 'Weapon Mastery (Weapon Master)' }] }
    ]
  }
};

function applyWave1ToCorpus(entries) {
  const byId = new Map();
  entries.forEach(e => { if (e && e.id) byId.set(e.id, e); });
  let patchedCabs = 0;
  let patchedArchs = 0;
  let addedArchFeatures = 0;

  for (const [id, patch] of Object.entries(WAVE1_CAB_PATCHES)) {
    const target = byId.get(id);
    if (!target) continue;
    if (Array.isArray(patch.effects)) target.effects = JSON.parse(JSON.stringify(patch.effects));
    if (Array.isArray(patch.modes)) target.modes = JSON.parse(JSON.stringify(patch.modes));
    patchedCabs++;
  }

  for (const [archId, prog] of Object.entries(WAVE1_ARCHETYPE_PROGRESSIONS)) {
    const arch = byId.get(archId);
    if (!arch) continue;
    arch.progression = JSON.parse(JSON.stringify(prog));
    patchedArchs++;
  }

  for (const feat of WAVE1_ARCHETYPE_FEATURES) {
    if (byId.has(feat.id)) {
      const existing = byId.get(feat.id);
      Object.assign(existing, JSON.parse(JSON.stringify(feat)));
    } else {
      entries.push(JSON.parse(JSON.stringify(feat)));
      byId.set(feat.id, feat);
      addedArchFeatures++;
    }
  }

  entries.sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));
  return { patchedCabs, patchedArchs, addedArchFeatures };
}

module.exports = {
  WAVE1_CAB_PATCHES,
  WAVE1_ARCHETYPE_FEATURES,
  WAVE1_ARCHETYPE_PROGRESSIONS,
  applyWave1ToCorpus
};
