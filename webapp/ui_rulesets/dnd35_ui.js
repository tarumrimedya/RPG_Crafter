/**
 * D&D 3.5e Sheet Ruleset UI Adapter (`ui_rulesets/dnd35_ui.js`)
 * Preserves exact D&D 3.5e RAW UI behavior with zero visual change.
 */
(function (root) {
  'use strict';

  function _getRegistry() {
    if (root.SheetRulesetUI) return root.SheetRulesetUI;
    if (typeof require === 'function') {
      try { return require('./registry.js'); } catch (_e) { return null; }
    }
    return null;
  }

  function _abilityMod(score) {
    if (root.RuleEngine && typeof root.RuleEngine.getAbilityMod === 'function') {
      return Number(root.RuleEngine.getAbilityMod(score)) || 0;
    }
    return Math.floor((Number(score || 10) - 10) / 2);
  }

  function _fmtSigned(n) {
    const v = Number(n) || 0;
    return v >= 0 ? `+${v}` : String(v);
  }

  const adapter = {
    id: 'dnd35',

    resolveDefensiveCasting(doc, ctx = {}) {
      const lvl = Math.max(0, Number(ctx.spellLevel) || 0);
      const rs = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function')
        ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true })
        : null;
      const dc = (rs && typeof rs.calcDefensiveCastingDc === 'function') ? rs.calcDefensiveCastingDc(lvl) : (15 + lvl);
      const concSkill = (Array.isArray(doc?.skills) ? doc.skills : [])
        .find(s => s && s.name && String(s.name).toLowerCase() === 'concentration');
      const concRanks = Number(concSkill?.ranks) || 0;
      const concMisc = Number(concSkill?.misc) || 0;
      const conMod = _abilityMod(doc?.abilities?.con ?? 10);
      const bonus = concRanks + conMod + concMisc;
      return {
        dc,
        bonus,
        sourceLabel: 'Concentration Skill',
        hintText: `DC ${dc} • No AoO`,
        tooltip: 'Concentrate to avoid AoO (DC 15 + Spell Level)'
      };
    },

    resolveOffHandPowerAttack(_paVal) {
      // D&D 3.5e PHB p.98: light weapons do not gain Power Attack bonus damage (single off-hand roll stays 0).
      return 0;
    },

    buildCombatChecks(doc, derived, ctx = {}) {
      const ops = ctx.ops || {};
      const defOps = ctx.defOps || {};
      const grappleTotal = Number(ctx.grappleTotal) || 0;
      const strMod = Number(ctx.strMod) || 0;
      const bab = Number(ctx.bab) || 0;
      const sizeKey = String(ctx.sizeKey || 'medium');
      const wepName = String(ctx.wepName || '');
      const specialSizeMod = Number(ctx.specialSizeMod) || 0;
      const meleeAtkBase = Number(ctx.meleeAtkBase) || 0;
      const wepHandMod = Number(ctx.wepHandMod) || 0;
      const featIds = ctx.featIds instanceof Set ? ctx.featIds : new Set();
      const fmt = typeof ctx.fmtSigned === 'function' ? ctx.fmtSigned : _fmtSigned;
      const getSkillInfo = typeof ctx.getCombatSkillInfo === 'function' ? ctx.getCombatSkillInfo : null;

      const grpBd = ctx.grappleBreakdown || derived?.combat?.grappleBreakdown || doc?.grappleBreakdown || null;
      const grappleRows = grpBd ? [
        { label: 'Base Attack Bonus', value: fmt(grpBd.bab), isNeg: grpBd.bab < 0 },
        { label: grpBd.abilityLabel || 'Strength', value: fmt(grpBd.abilityMod), isNeg: grpBd.abilityMod < 0 },
        grpBd.sizeMod !== 0 ? { label: 'Special Size Modifier', sub: [String(grpBd.sizeKey || sizeKey)], value: fmt(grpBd.sizeMod), isNeg: grpBd.sizeMod < 0 } : null,
        ...(Array.isArray(grpBd.bonusBuckets) && grpBd.bonusBuckets.length > 0
          ? grpBd.bonusBuckets.filter(b => b && b.val).map(b => ({ label: b.source || 'Modifier', sub: b.type && String(b.type).toLowerCase() !== 'untyped' ? [b.type] : [], value: fmt(b.val), isNeg: b.val < 0 }))
          : (ops.grapple ? [{ label: 'Feat / Misc Bonus', value: fmt(ops.grapple), isNeg: ops.grapple < 0 }] : [])),
        { label: 'Total Grapple', value: fmt(grappleTotal), isTotal: true, isNeg: grappleTotal < 0 }
      ].filter(Boolean) : [
        { label: 'Base Attack Bonus', value: fmt(bab), isNeg: bab < 0 },
        { label: 'Strength', value: fmt(strMod), isNeg: strMod < 0 },
        specialSizeMod !== 0 ? { label: 'Special Size Modifier', sub: [sizeKey], value: fmt(specialSizeMod), isNeg: specialSizeMod < 0 } : null,
        ops.grapple ? { label: 'Feat / Misc Bonus', value: fmt(ops.grapple), isNeg: ops.grapple < 0 } : null,
        { label: 'Total Grapple', value: fmt(grappleTotal), isTotal: true, isNeg: grappleTotal < 0 }
      ].filter(Boolean);

      const checks = [
        {
          key: 'grapple',
          name: 'Grapple',
          bonus: grappleTotal,
          spark: ops.grapple ? `+${ops.grapple} Feat` : '',
          note: 'Opposed grapple check (BAB + STR + Special Size)',
          breakdownRows: grappleRows
        }
      ];

      const handLabel = wepHandMod > 0 ? ' · 2H +4' : (wepHandMod < 0 ? ' · Light -4' : '');
      const sunderSpark = [
        `Melee ${fmt(meleeAtkBase)}`,
        wepHandMod ? (wepHandMod > 0 ? '2-Handed +4' : 'Light -4') : '',
        ops.sunder ? `+${ops.sunder} Improved Sunder` : '',
        'Compare target weapon size (±4/step, PHB p.158)'
      ].filter(Boolean).join(' · ');
      const disarmSpark = [
        `Melee ${fmt(meleeAtkBase)}`,
        wepHandMod ? (wepHandMod > 0 ? '2-Handed +4' : 'Light -4') : '',
        ops.disarm ? `+${ops.disarm} Improved Disarm` : '',
        'Compare size vs defender (±4/step, PHB p.155)'
      ].filter(Boolean).join(' · ');

      const candidates = [
        { key: 'trip', name: 'Trip', featId: 'feat-improved-trip', statBase: strMod + specialSizeMod, bonus: Number(ops.trip) || 0, spark: ops.trip ? `+${ops.trip} Feat` : 'Feat Ready', note: 'STR check (+4 size/step); Improved Trip avoids AoO' },
        { key: 'sunder', name: 'Sunder', featId: 'feat-improved-sunder', statBase: meleeAtkBase + wepHandMod, bonus: Number(ops.sunder) || 0, spark: sunderSpark, note: `Opposed melee attack (${fmt(meleeAtkBase)}${handLabel}${ops.sunder ? ` · +${ops.sunder} Feat` : ''}); size diff ±4/step (PHB p.158)` },
        { key: 'bullRush', name: 'Bull Rush', featId: 'feat-improved-bull-rush', statBase: strMod + specialSizeMod, bonus: Number(ops.bullRush || ops.bullrush) || 0, spark: ops.bullRush || ops.bullrush ? `+${ops.bullRush || ops.bullrush} Feat` : 'Feat Ready', note: 'Opposed STR check (+4 size/step); Improved Bull Rush avoids AoO' },
        { key: 'disarm', name: 'Disarm', featId: 'feat-improved-disarm', statBase: meleeAtkBase + wepHandMod, bonus: Number(ops.disarm) || 0, spark: disarmSpark, note: `Opposed melee attack (${fmt(meleeAtkBase)}${handLabel}${ops.disarm ? ` · +${ops.disarm} Feat` : ''}); size diff ±4/step (PHB p.155)` },
        { key: 'overrun', name: 'Overrun', featId: 'feat-improved-overrun', statBase: strMod + specialSizeMod, bonus: Number(ops.overrun) || 0, spark: ops.overrun ? `+${ops.overrun} Feat` : 'Feat Ready', note: 'Opposed STR check; target cannot avoid (Improved Overrun)' },
        { key: 'feint', name: 'Feint (Bluff)', featId: 'feat-improved-feint', statBase: Number(getSkillInfo?.('Bluff')?.total || 0), bonus: 0, spark: 'Move Action', note: 'Bluff vs Sense Motive + BAB; Move action w/ Improved Feint' }
      ];

      candidates.forEach(c => {
        if (featIds.has(c.featId) || c.bonus > 0) {
          const totalCk = c.statBase + c.bonus;
          let bdRows = [];
          if (c.key === 'sunder' || c.key === 'disarm') {
            bdRows = [
              { label: `Melee Attack${wepName ? ` (${wepName})` : ''}`, value: fmt(meleeAtkBase), isNeg: meleeAtkBase < 0 },
              wepHandMod !== 0 ? { label: wepHandMod > 0 ? 'Two-Handed Weapon' : 'Light Weapon', value: fmt(wepHandMod), isNeg: wepHandMod < 0 } : null,
              c.bonus ? { label: c.key === 'sunder' ? 'Improved Sunder / Feat' : 'Improved Disarm / Feat', value: fmt(c.bonus), isNeg: c.bonus < 0 } : null,
              { label: `Total ${c.name}`, value: fmt(totalCk), isTotal: true, isNeg: totalCk < 0 },
              { isNote: true, label: c.key === 'sunder' ? 'Compare target weapon size (±4/step, PHB p.158).' : 'Compare size vs defender (±4/step, PHB p.155).' }
            ].filter(Boolean);
          } else if (c.key === 'feint') {
            bdRows = [
              { label: 'Bluff Check Total', value: fmt(c.statBase), isNeg: c.statBase < 0 },
              { label: 'Total Feint', value: fmt(totalCk), isTotal: true, isNeg: totalCk < 0 },
              { isNote: true, label: c.note }
            ];
          } else {
            bdRows = [
              { label: 'Strength', value: fmt(strMod), isNeg: strMod < 0 },
              specialSizeMod !== 0 ? { label: 'Special Size Modifier', sub: [sizeKey], value: fmt(specialSizeMod), isNeg: specialSizeMod < 0 } : null,
              c.bonus ? { label: `Improved ${c.name} / Feat`, value: fmt(c.bonus), isNeg: c.bonus < 0 } : null,
              { label: `Total ${c.name}`, value: fmt(totalCk), isTotal: true, isNeg: totalCk < 0 },
              { isNote: true, label: c.note }
            ].filter(Boolean);
          }
          checks.push({
            key: c.key,
            name: c.name,
            bonus: totalCk,
            spark: c.spark || (c.bonus > 0 ? `+${c.bonus} Feat` : 'Feat Ready'),
            note: c.note,
            breakdownRows: bdRows
          });
        }
      });

      Object.entries(defOps).forEach(([k, v]) => {
        if (Number(v) > 0) {
          const resBonus = strMod + specialSizeMod + Number(v);
          const capK = k.charAt(0).toUpperCase() + k.slice(1);
          checks.push({
            key: `resist_${k}`,
            name: `Resist ${capK}`,
            bonus: resBonus,
            spark: `+${v} Resist`,
            note: `Defender STR check vs ${k}`,
            breakdownRows: [
              { label: 'Strength', value: fmt(strMod), isNeg: strMod < 0 },
              specialSizeMod !== 0 ? { label: 'Special Size Modifier', sub: [sizeKey], value: fmt(specialSizeMod), isNeg: specialSizeMod < 0 } : null,
              { label: `Resist ${capK} Bonus`, value: fmt(Number(v)) },
              { label: `Total Resist ${capK}`, value: fmt(resBonus), isTotal: true, isNeg: resBonus < 0 }
            ].filter(Boolean)
          });
        }
      });

      return checks;
    },

    formatSkillBreakdownMeta(item, doc, _derived) {
      const abMod = _abilityMod(doc?.abilities?.[item?.stat] || 10);
      const ranks = Number(item?.ranks) || 0;
      const misc = Number(item?.misc) || 0;
      const acpVal = Number(item?.acpVal) || 0;
      const buffMod = Number(item?.buffMod) || 0;
      const subtitle = `${item?.isClass ? '★ Class Skill (1 pt/rank)' : 'Cross-Class (2 pts/rank)'}${item?.untrained === false ? ' · Requires ≥1 rank to roll' : ''}`;
      return {
        subtitle,
        classSkillTrainedBonus: 0,
        extraRows: [],
        itemBuffsTotal: buffMod + misc,
        swimDoubleAcp: true,
        total: ranks + abMod + misc + acpVal + buffMod
      };
    },

    renderPlayClassMechanicsHtml(_doc, _derived) {
      return '';
    }
  };

  const reg = _getRegistry();
  if (reg && typeof reg.register === 'function') {
    reg.register('dnd35', adapter);
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = adapter;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
