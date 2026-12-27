'use strict';

/**
 * Shared Pass-2 parent-spell inheritance for Spell Compendium & PHB2 V3 compilers.
 * Resolves "This spell functions/works like <base>, except..." (including transitive chains
 * like Celerity, Greater -> Celerity -> Celerity, Lesser) and fills ONLY omitted header fields
 * (and base effects[] when no overriding mechanics exist).
 */

function normParentKey(s) {
  return String(s || '')
    .replace(/\u2019/g, "'")
    .replace(/\b([a-z]*?(?:fi|fl))\s+([a-z]{2,})\b/gi, '$1$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function flipComma(name) {
  const m = String(name || '').match(/^([^,]+),\s*(.+)$/);
  return m ? `${m[2].trim()} ${m[1].trim()}` : null;
}

function cloneJson(v) {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}

const WIZARD_PREFIX_RX = /^(?:bigby|evard|leomund|melf|mordenkainen|otiluke|otto|rary|tenser|drawmij|nystul|tasha|snilloc)'s\s+/i;

function resolveSpellRef(refRaw, byNorm, byCompact) {
  if (!refRaw) return null;
  const cleaned = String(refRaw)
    .replace(/\u2019/g, "'")
    .replace(/\b([a-z]*?(?:fi|fl))\s+([a-z]{2,})\b/gi, '$1$2')
    .replace(/\s+\bspell$/i, '')
    .trim();
  const cands = [cleaned];
  if (WIZARD_PREFIX_RX.test(cleaned)) {
    const bare = cleaned.replace(WIZARD_PREFIX_RX, '').trim();
    if (/^mordenkainen's\s+/i.test(cleaned)) cands.push(`mage's ${bare}`);
    cands.push(bare);
  }
  for (const cand of cands) {
    const nk = normParentKey(cand);
    if (!nk) continue;
    if (byNorm.has(nk)) return byNorm.get(nk);
    const ck = nk.replace(/\s+/g, '');
    if (byCompact.has(ck)) return byCompact.get(ck);
  }
  return null;
}

const ENERGY_SWAP_RX = /\bexcept\b[^.]{0,100}\b(?:deals?|inflicts?)\s+(acid|cold|electricity|fire|sonic|force)\s+damage\b/i;
const OVERRIDE_NUM_RX = /\b(?:\d+d\d+|[+-]\s*\d+|maximum|max\s+\+?\d+|\d+\s+points?|bonus\s+(?:of|to|is)|negative\s+level)\b|\b(?:instead\s+of|replaces?|rather\s+than)\b/i;

function normInheritedCt(rawCt) {
  const s = String(rawCt || '').trim();
  if (/^round$/i.test(s)) return '1 round';
  if (/^minute$/i.test(s)) return '1 minute';
  if (/^hour$/i.test(s)) return '1 hour';
  return s;
}

const SHORT_RANGE_MAP = {
  close: 'Close (25 ft. + 5 ft./2 levels)',
  medium: 'Medium (100 ft. + 10 ft./level)',
  long: 'Long (400 ft. + 40 ft./level)',
  touch: 'Touch',
  personal: 'Personal',
};
function normInheritedRange(rawRange) {
  const s = String(rawRange || '').trim();
  return SHORT_RANGE_MAP[s.toLowerCase()] || s;
}

/**
 * @param {Array} compiledSpells - Newly compiled V3 spell entries in this chunk
 * @param {Array} priorPools - Arrays of already-existing V3 spells (srd_spells, etc.)
 * @param {Map<string, object>} missingMetaById - Tracks which raw header fields were omitted
 * @param {Function} inferBuffTargetMode - Target mode helper from compiler
 * @returns {{ inheritedMetaCount: number, inheritedEffectsCount: number, unresolvedRefs: string[] }}
 */
function applyParentSpellInheritance(compiledSpells, priorPools, missingMetaById, inferBuffTargetMode) {
  const byNorm = new Map();
  const byCompact = new Map();

  const indexSpell = (sp, preferOverwrite) => {
    if (!sp || !sp.id || !sp.name) return;
    const keys = [sp.name];
    const fl = flipComma(sp.name);
    if (fl) keys.push(fl);
    if (Array.isArray(sp.aliases)) keys.push(...sp.aliases);
    keys.forEach((k) => {
      const nk = normParentKey(k);
      if (!nk) return;
      if (preferOverwrite || !byNorm.has(nk)) byNorm.set(nk, sp);
      const ck = nk.replace(/\s+/g, '');
      if (ck && (preferOverwrite || !byCompact.has(ck))) byCompact.set(ck, sp);
    });
  };

  // Compiled chunk entries first or priorPools first: priorPools hold canonical base PHB spells
  (priorPools || []).forEach((pool) => {
    if (Array.isArray(pool)) pool.forEach((sp) => indexSpell(sp, false));
  });
  compiledSpells.forEach((sp) => indexSpell(sp, false));

  const refRx = /\bThis spell (?:functions|works|operates|is\s+the\s+same) (?:just )?(?:like|as) (?:the )?([a-z][a-z '\-\u2019]+?)(?:\s*\([^)]*\))?(?:,\s*(?:except|but)|\s+(?:except|but)|\s+spell\b|\.|,)/i;
  const asRx = /^As (?:the )?([a-z][a-z '\-\u2019]+?)(?:\s*\([^)]*\))?(?:,\s*(?:except|but)|\s+(?:except|but))/i;

  const inheritedIds = new Set();
  const inheritedEffectIds = new Set();
  const unresolvedSet = new Set();

  // Up to 4 passes handle multi-hop chains (Greater Celerity -> Celerity -> Lesser Celerity)
  for (let pass = 0; pass < 4; pass++) {
    let anyChangedThisPass = false;

    for (const sp of compiledSpells) {
      const miss = missingMetaById.get(sp.id);
      if (!miss) continue;

      const txt = String(sp.text || '');
      const rm = txt.match(refRx) || txt.match(asRx);
      let parent = rm ? resolveSpellRef(rm[1], byNorm, byCompact) : null;

      if (!parent && miss.components && miss.duration) {
        const tm = sp.name.match(/^(.+?),\s*(?:Mass|Greater|Lesser|Swift|Chain)$/i);
        if (tm) parent = resolveSpellRef(tm[1], byNorm, byCompact);
      }

      if (!parent && rm) {
        unresolvedSet.add(`${sp.name} -> ${rm[1].trim()}`);
        continue;
      }
      if (!parent || parent.id === sp.id) continue;
      if (rm) unresolvedSet.delete(`${sp.name} -> ${rm[1].trim()}`);

      let changed = false;

      // 1. Components
      const pComps = parent.spell && Array.isArray(parent.spell.components) && parent.spell.components.length
        ? parent.spell.components
        : (Array.isArray(parent.components) ? parent.components : []);
      if (miss.components && (!sp.spell.components || sp.spell.components.length === 0) && pComps.length > 0) {
        sp.spell.components = pComps.slice();
        sp.components = pComps.slice();
        changed = true;
      }

      // 2. Casting Time / Action
      const pAct = parent.delivery && parent.delivery.action;
      const pCt = normInheritedCt((parent.delivery && parent.delivery.castingTime) || parent.castingTime);
      if (miss.castingTime && pCt && sp.castingTime !== pCt) {
        sp.delivery.action = pAct || sp.delivery.action;
        sp.delivery.castingTime = pCt;
        sp.castingTime = pCt;
        changed = true;
      }

      // 3. Range
      const pRange = normInheritedRange((parent.delivery && parent.delivery.range) || parent.range);
      if (miss.range && pRange && sp.range !== pRange) {
        sp.delivery.range = pRange;
        sp.range = pRange;
        changed = true;
      }

      // 4. Target / Area (only when child omitted BOTH target & area)
      const pArea = (parent.delivery && parent.delivery.area) || parent.area || null;
      const pTarget = (parent.delivery && parent.delivery.target) || parent.target || null;
      if (miss.area && miss.target && (pArea || pTarget)) {
        if (pArea && sp.delivery.area !== pArea) {
          sp.delivery.area = pArea;
          sp.area = pArea;
          changed = true;
        }
        if (pTarget && sp.delivery.target !== pTarget) {
          sp.delivery.target = pTarget;
          sp.target = pTarget;
          changed = true;
        }
      }

      // 5. Duration
      const pDurCode = parent.lifecycle && parent.lifecycle.duration;
      const pDurTxt = (parent.lifecycle && parent.lifecycle.durationText) || parent.duration;
      const pDismiss = !!(parent.lifecycle && parent.lifecycle.dismissible);
      if (miss.duration && pDurTxt && (sp.duration !== pDurTxt || sp.lifecycle.duration !== pDurCode)) {
        sp.lifecycle.duration = pDurCode || sp.lifecycle.duration;
        sp.lifecycle.durationText = pDurTxt;
        sp.lifecycle.dismissible = pDismiss;
        sp.duration = pDurTxt;
        changed = true;
      }

      // 6. Saving Throw
      const pSave = parent.save || parent.savingThrow;
      if (miss.savingThrow && pSave && pSave !== 'None' && sp.save !== pSave) {
        sp.save = pSave;
        if (parent.delivery && parent.delivery.save && !sp.delivery.save) {
          sp.delivery.save = cloneJson(parent.delivery.save);
        }
        changed = true;
      }

      // 7. Spell Resistance
      const pSrLabel = parent.delivery && parent.delivery.spellResistance;
      if (miss.spellResistance && pSrLabel && (sp.delivery.spellResistance !== pSrLabel || sp.sr !== Boolean(parent.sr))) {
        sp.delivery.spellResistance = pSrLabel;
        sp.sr = parent.sr !== undefined ? Boolean(parent.sr) : !/\bno\b/i.test(pSrLabel);
        changed = true;
      }

      // 8. Descriptors (fill empty or "see text" descriptors)
      const pDesc = parent.spell && Array.isArray(parent.spell.descriptors) ? parent.spell.descriptors : [];
      const childDescNeedsFill = !sp.spell.descriptors || sp.spell.descriptors.length === 0
        || sp.spell.descriptors.some(d => /see text/i.test(d));
      if (childDescNeedsFill && pDesc.length > 0 && !pDesc.every(d => /see text/i.test(d))) {
        const cleanParentDesc = pDesc.filter(d => !/see text/i.test(d));
        if (cleanParentDesc.length > 0) {
          sp.spell.descriptors = cleanParentDesc.slice();
          sp.descriptors = cleanParentDesc.join(', ');
          changed = true;
        }
      }

      // 9. Base mechanical effects (guard against numeric/energy overrides; handle clean energy swaps)
      const excM = txt.match(/\b(?:except|but)\b([\s\S]*)$/i);
      const excTail = excM ? excM[1] : '';
      const swapEnergyM = excTail.match(ENERGY_SWAP_RX) || txt.match(ENERGY_SWAP_RX);
      const hasNumericOverride = OVERRIDE_NUM_RX.test(excTail) || /\b(?:instead\s+of|replaces?|rather\s+than)\b/i.test(txt);

      if (
        Array.isArray(sp.effects) && sp.effects.length === 0 &&
        (!Array.isArray(sp.powers) || sp.powers.length === 0) &&
        Array.isArray(parent.effects) && parent.effects.length > 0 &&
        !hasNumericOverride
      ) {
        const cloned = cloneJson(parent.effects);
        if (swapEnergyM) {
          const newEnergy = swapEnergyM[1][0].toUpperCase() + swapEnergyM[1].slice(1).toLowerCase();
          cloned.forEach((b) => {
            if (b && b.type === 'roll' && b.kind === 'Damage') b.dmgType = newEnergy;
          });
        }
        sp.effects = cloned;
        if ((!sp.choices || sp.choices.length === 0) && Array.isArray(parent.choices) && parent.choices.length > 0) {
          sp.choices = cloneJson(parent.choices);
        }
        inheritedEffectIds.add(sp.id);
        changed = true;
      } else if (
        swapEnergyM && !hasNumericOverride && Array.isArray(sp.effects) && sp.effects.length > 0 &&
        parent.effects && parent.effects.length > 0
      ) {
        // Also upgrade Lesser/Mass pure energy swaps when parent already had the canonical dice scaling
        const cloned = cloneJson(parent.effects);
        const newEnergy = swapEnergyM[1][0].toUpperCase() + swapEnergyM[1].slice(1).toLowerCase();
        cloned.forEach((b) => {
          if (b && b.type === 'roll' && b.kind === 'Damage') b.dmgType = newEnergy;
        });
        if (JSON.stringify(sp.effects) !== JSON.stringify(cloned)) {
          sp.effects = cloned;
          inheritedEffectIds.add(sp.id);
          changed = true;
        }
      }

      if (changed) {
        if (typeof inferBuffTargetMode === 'function') {
          sp.buffTargetMode = inferBuffTargetMode(sp.delivery.range, sp.delivery.target, sp.text);
        }
        inheritedIds.add(sp.id);
        anyChangedThisPass = true;
      }
    }

    if (!anyChangedThisPass) break;
  }

  return {
    inheritedMetaCount: inheritedIds.size,
    inheritedEffectsCount: inheritedEffectIds.size,
    unresolvedRefs: Array.from(unresolvedSet),
  };
}

module.exports = { applyParentSpellInheritance };
