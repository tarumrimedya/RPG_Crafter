/**
 * 4 Neutral Mannequin Fixtures for Harness Closed-Loop Simulation (1ms, 0-token).
 * Used strictly for intrinsic verification; active-character deltas remain informational only.
 */
'use strict';

module.exports = {
  wielder: {
    id: 'mannequin-wielder',
    name: 'Neutral Wielder',
    race: 'Human',
    size: 'Medium',
    classes: 'Fighter 10',
    level: 10,
    abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
    bodySlots: {},
    inventory: [],
    buffs: [],
    feats: []
  },
  acBearer: {
    id: 'mannequin-ac-bearer',
    name: 'Neutral AC Bearer',
    race: 'Human',
    size: 'Medium',
    classes: 'Fighter 5',
    level: 5,
    abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 10, cha: 10 },
    bodySlots: {},
    inventory: [],
    buffs: [],
    feats: []
  },
  caster: {
    id: 'mannequin-caster',
    name: 'Neutral Caster',
    race: 'Human',
    size: 'Medium',
    classes: 'Wizard 10',
    level: 10,
    abilities: { str: 10, dex: 12, con: 12, int: 18, wis: 10, cha: 10 },
    bodySlots: {},
    inventory: [],
    buffs: [],
    feats: []
  },
  creature: {
    id: 'mannequin-creature',
    name: 'Neutral Creature',
    ruleset: 'dnd35',
    race: 'Human',
    size: 'Medium',
    classes: 'Fighter 6',
    level: 6,
    abilities: { str: 16, dex: 12, con: 16, int: 8, wis: 10, cha: 8 },
    bodySlots: {},
    inventory: [],
    buffs: [],
    feats: []
  },
  pf1: {
    wielder: {
      id: 'mannequin-pf1-wielder',
      name: 'Neutral PF1e Wielder',
      ruleset: 'pf1',
      race: 'Human',
      size: 'Medium',
      classes: 'Fighter 10',
      level: 10,
      abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
      bodySlots: {},
      inventory: [],
      buffs: [],
      feats: []
    },
    acBearer: {
      id: 'mannequin-pf1-ac-bearer',
      name: 'Neutral PF1e AC Bearer',
      ruleset: 'pf1',
      race: 'Human',
      size: 'Medium',
      classes: 'Fighter 5',
      level: 5,
      abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 10, cha: 10 },
      bodySlots: {},
      inventory: [],
      buffs: [],
      feats: []
    },
    caster: {
      id: 'mannequin-pf1-caster',
      name: 'Neutral PF1e Caster',
      ruleset: 'pf1',
      race: 'Human',
      size: 'Medium',
      classes: 'Wizard 10',
      level: 10,
      abilities: { str: 10, dex: 12, con: 12, int: 18, wis: 10, cha: 10 },
      bodySlots: {},
      inventory: [],
      buffs: [],
      feats: []
    },
    creature: {
      id: 'mannequin-pf1-creature',
      name: 'Neutral PF1e Creature',
      ruleset: 'pf1',
      race: 'Human',
      size: 'Medium',
      classes: 'Fighter 6',
      level: 6,
      abilities: { str: 16, dex: 12, con: 16, int: 8, wis: 10, cha: 8 },
      bodySlots: {},
      inventory: [],
      buffs: [],
      feats: []
    }
  }
};
