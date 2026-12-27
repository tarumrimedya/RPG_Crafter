/**
 * Shared pure d20 physics (`rulesets/_d20_core.js`) used identically by D&D 3.5e and PF1e.
 * Divergent rules (HP death threshold, skills, bonus types, CMB/CMD, tactical toggles) stay in each ruleset plugin.
 */
(function (root) {
  'use strict';

  const ABILITIES = [
    ['str', 'Strength'],
    ['dex', 'Dexterity'],
    ['con', 'Constitution'],
    ['int', 'Intelligence'],
    ['wis', 'Wisdom'],
    ['cha', 'Charisma']
  ];

  const CREATURE_SIZES = [
    'Fine', 'Diminutive', 'Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan', 'Colossal'
  ];

  const SIZE_AC_ATTACK_MODS = {
    Fine: 8, Diminutive: 4, Tiny: 2, Small: 1, Medium: 0, Large: -1, Huge: -2, Gargantuan: -4, Colossal: -8
  };

  const USAGE_RESET_CADENCE = Object.freeze({
    perEncounter: Object.freeze(['encounterEnd', 'longRest']),
    perHour: Object.freeze(['hourPass', 'longRest']),
    perDay: Object.freeze(['longRest'])
  });

  function calcAbilityMod(score) {
    if (score === null || score === undefined || score === '' || score === '—' || score === '-') return 0;
    if (typeof score === 'object') {
      if (score.nonability) return 0;
      const n = Number(score.total ?? score.score ?? score.value);
      return Number.isFinite(n) ? Math.floor((n - 10) / 2) : 0;
    }
    const n = Number(score);
    return Number.isFinite(n) ? Math.floor((n - 10) / 2) : 0;
  }

  function calcIterativeBab(bab, preEpicBab) {
    const eff = Math.max(0, Math.floor(Number(bab) || 0));
    const countBasis = (preEpicBab !== undefined && preEpicBab !== null && Number.isFinite(Number(preEpicBab)))
      ? Math.max(0, Math.floor(Number(preEpicBab)))
      : eff;
    const attackCount = Math.min(4, Math.max(1, Math.floor((Math.max(1, countBasis) - 1) / 5) + 1));
    const out = [];
    for (let i = 0; i < attackCount; i++) out.push(eff - i * 5);
    return out;
  }

  function calcBaseSave(level, progression) {
    const lvl = Math.max(0, Math.floor(Number(level) || 0));
    if (lvl === 0) return 0;
    return progression === 'good' ? (2 + Math.floor(lvl / 2)) : Math.floor(lvl / 3);
  }

  function stepWeaponDamageDice(baseDiceStr, steps = 0) {
    const s = Math.trunc(Number(steps) || 0);
    if (!baseDiceStr || s === 0) return baseDiceStr;
    const cleanStr = String(baseDiceStr).trim().toLowerCase().replace(/\s+/g, '');
    const UP_LADDERS = [
      ['1', '1d2', '1d3', '1d4', '1d6', '1d8', '2d6', '3d6', '4d6', '6d6', '8d6', '12d6', '16d6'],
      ['1d10', '2d8', '3d8', '4d8', '6d8', '8d8', '12d8'],
      ['1d12', '3d6', '4d6', '6d6', '8d6', '12d6', '16d6'],
      ['2d4', '2d6', '3d6', '4d6', '6d6', '8d6', '12d6', '16d6'],
      ['2d6', '3d6', '4d6', '6d6', '8d6', '12d6', '16d6'],
      ['2d8', '3d8', '4d8', '6d8', '8d8', '12d8'],
      ['2d10', '4d8', '6d8', '8d8', '12d8']
    ];
    if (s > 0) {
      for (let i = 0; i < UP_LADDERS.length; i++) {
        const ladder = UP_LADDERS[i];
        const idx = ladder.indexOf(cleanStr);
        if (idx !== -1) return ladder[Math.min(ladder.length - 1, idx + s)];
      }
    } else {
      const DOWN_ONE = {
        '1d2': '1', '1d3': '1d2', '1d4': '1d3', '1d6': '1d4', '1d8': '1d6',
        '1d10': '1d8', '1d12': '1d10', '2d4': '1d6', '2d6': '1d10',
        '2d8': '1d10', '2d10': '2d8', '3d6': '2d6', '3d8': '2d8',
        '4d6': '3d6', '4d8': '3d8', '6d6': '4d6', '6d8': '4d8',
        '8d6': '6d6', '8d8': '6d8', '12d6': '8d6', '12d8': '8d8', '16d6': '12d6'
      };
      let cur = cleanStr;
      for (let k = 0; k < Math.abs(s); k++) {
        if (DOWN_ONE[cur]) {
          cur = DOWN_ONE[cur];
        } else {
          const dm = cur.match(/^(\d+)d(\d+)$/);
          if (dm) cur = Math.max(1, parseInt(dm[1], 10) - 1) + 'd' + dm[2];
          else break;
        }
      }
      return cur;
    }
    const match = cleanStr.match(/^(\d+)d(\d+)$/);
    if (match) return `${Math.max(1, parseInt(match[1], 10) + s)}d${parseInt(match[2], 10)}`;
    return baseDiceStr;
  }

  function durationToRounds(durationText, casterLevel = 1) {
    const raw = String(durationText || '').trim();
    if (!raw || /instantaneous|permanent|concentration|dismissible\s+only/i.test(raw)) return null;
    const cl = Math.max(1, Number(casterLevel) || 1);
    const WORD_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
    const normalized = raw.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/gi, (m) => String(WORD_NUM[m.toLowerCase()] || m));
    const perLvl = normalized.match(/(\d+)\s*(round|rd|rds|rounds|min|mins|minute|minutes|hour|hr|hrs|hours|day|days)\.?\s*\/\s*(?:level|cl)/i);
    if (perLvl) {
      const n = parseInt(perLvl[1], 10) || 1;
      const u = perLvl[2].toLowerCase();
      if (u.startsWith('r')) return n * cl;
      if (u.startsWith('m')) return n * 10 * cl;
      if (u.startsWith('h')) return n * 600 * cl;
      if (u.startsWith('d')) return n * 14400 * cl;
    }
    const fixed = normalized.match(/^(\d+)\s*(round|rd|rds|rounds|min|mins|minute|minutes|hour|hr|hrs|hours|day|days)\b/i);
    if (fixed) {
      const n = parseInt(fixed[1], 10) || 0;
      if (n <= 0) return null;
      const u = fixed[2].toLowerCase();
      if (u.startsWith('r')) return n;
      if (u.startsWith('m')) return n * 10;
      if (u.startsWith('h')) return n * 600;
      if (u.startsWith('d')) return n * 14400;
    }
    return null;
  }

  function formatRoundsDuration(rounds) {
    const r = Math.max(0, Math.floor(Number(rounds) || 0));
    if (r <= 0) return 'Expired';
    if (r >= 14400 && r % 14400 === 0) {
      const d = r / 14400;
      return d === 1 ? '24 hr' : `${d} days`;
    }
    if (r >= 600 && r % 600 === 0) return `${r / 600} hr`;
    if (r >= 10 && r % 10 === 0 && r < 600) return `${r / 10} min`;
    return `${r} ${r === 1 ? 'round' : 'rounds'}`;
  }

  function resolveEnergyHealingEffect(isUndead, energyType = 'positive', amount = 0) {
    const amt = Math.max(0, Math.floor(Number(amount) || 0));
    const eLow = String(energyType || 'positive').trim().toLowerCase();
    const isNeg = eLow.includes('neg') || eLow.includes('inflict') || eLow.includes('harm');
    const heals = isUndead ? isNeg : !isNeg;
    return {
      mode: heals ? 'heal' : 'damage',
      delta: heals ? amt : -amt,
      inverted: Boolean(isUndead),
      energyType: isNeg ? 'Negative' : 'Positive'
    };
  }

  function resolveEffectiveSizeScope(values) {
    if (!Array.isArray(values) || values.length === 0) return 0;
    let maxPos = 0;
    let minNeg = 0;
    values.forEach((raw) => {
      const v = Math.floor(Number(raw) || 0);
      if (v > maxPos) maxPos = v;
      if (v < minNeg) minNeg = v;
    });
    return maxPos + minNeg;
  }

  function resolveWeaponDamageDieSteps(entries) {
    if (!Array.isArray(entries) || entries.length === 0) {
      return { total: 0, actual: 0, effective: 0, sources: [] };
    }
    const pickWinners = (list) => {
      let bestPos = null;
      let bestNeg = null;
      list.forEach((entry) => {
        const val = Math.floor(Number(entry.value) || 0);
        if (val > 0 && (!bestPos || val > bestPos.val)) bestPos = { val, source: entry.source };
        if (val < 0 && (!bestNeg || val < bestNeg.val)) bestNeg = { val, source: entry.source };
      });
      const total = (bestPos ? bestPos.val : 0) + (bestNeg ? bestNeg.val : 0);
      const srcs = [];
      if (bestPos && bestPos.source) srcs.push(bestPos.source);
      if (bestNeg && bestNeg.source) srcs.push(bestNeg.source);
      return { total, srcs };
    };
    const act = pickWinners(entries.filter(e => e && e.category === 'actual'));
    const eff = pickWinners(entries.filter(e => e && e.category !== 'actual'));
    return {
      total: act.total + eff.total,
      actual: act.total,
      effective: eff.total,
      sources: [...act.srcs, ...eff.srcs]
    };
  }

  function getUsageModesResetOn(trigger) {
    const t = String(trigger || '').trim();
    if (!t) return [];
    return Object.keys(USAGE_RESET_CADENCE).filter(m => USAGE_RESET_CADENCE[m].includes(t));
  }

  const D20Core = {
    ABILITIES,
    CREATURE_SIZES,
    SIZE_AC_ATTACK_MODS,
    USAGE_RESET_CADENCE,
    calcAbilityMod,
    calcIterativeBab,
    calcBaseSave,
    stepWeaponDamageDice,
    durationToRounds,
    formatRoundsDuration,
    resolveEnergyHealingEffect,
    resolveEffectiveSizeScope,
    resolveWeaponDamageDieSteps,
    getUsageModesResetOn
  };

  if (root) root.D20Core = D20Core;
  if (typeof module !== 'undefined' && module.exports) module.exports = D20Core;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
