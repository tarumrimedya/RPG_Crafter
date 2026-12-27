/**
 * Pathfinder 1e Sheet Ruleset UI Adapter (`ui_rulesets/pf1_ui.js`)
 * Owns PF1e-specific Defensive Casting math, Off-Hand Power Attack, CMB/CMD Combat Checks,
 * +3 Class Skill breakdown metadata, and compact Wave 2-4 Play class mechanics controls.
 */
(function (root) {
  'use strict';

  const QUICK_FLEX_FEATS = Object.freeze([
    'Power Attack',
    'Improved Trip',
    'Dodge',
    'Blind-Fight'
  ]);

  const MEDIUM_SPIRITS = Object.freeze([
    { id: 'champion', label: 'Champion' },
    { id: 'archmage', label: 'Archmage' },
    { id: 'guardian', label: 'Guardian' },
    { id: 'hierophant', label: 'Hierophant' },
    { id: 'marshal', label: 'Marshal' },
    { id: 'trickster', label: 'Trickster' }
  ]);

  const OCCULTIST_SCHOOL_LABELS = Object.freeze({
    abjuration: 'Abj',
    conjuration: 'Conj',
    divination: 'Div',
    enchantment: 'Ench',
    evocation: 'Evoc',
    illusion: 'Illu',
    necromancy: 'Necro',
    transmutation: 'Trans'
  });

  function _getRegistry() {
    if (root.SheetRulesetUI) return root.SheetRulesetUI;
    if (typeof require === 'function') {
      try { return require('./registry.js'); } catch (_e) { return null; }
    }
    return null;
  }

  function _escHtml(val) {
    if (root.UI && typeof root.UI.escapeHtml === 'function') return root.UI.escapeHtml(val);
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _escAttr(val) {
    if (root.UI && typeof root.UI.escapeAttr === 'function') return root.UI.escapeAttr(val);
    return _escHtml(val);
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

  function _getPf1Ruleset(doc) {
    if (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function') {
      const rs = root.RuleEngine.getActiveRuleset(doc, { allowNull: true });
      if (rs && rs.id === 'pf1') return rs;
    }
    if (root.RuleEngine && root.RuleEngine.rulesets && root.RuleEngine.rulesets.pf1) {
      return root.RuleEngine.rulesets.pf1;
    }
    return null;
  }

  function _hasClass(doc, classRegex) {
    if (!doc) return false;
    const prog = Array.isArray(doc.levelProgression) ? doc.levelProgression : [];
    if (prog.some(r => r && r.active !== false && classRegex.test(String(r.className || r.classId || '')))) return true;
    const cls = doc.classLevels && typeof doc.classLevels === 'object' ? doc.classLevels : null;
    if (cls && Object.keys(cls).some(k => classRegex.test(String(k)) && Number(cls[k]) > 0)) return true;
    return false;
  }

  function _normFeatKey(v) {
    return String(v || '').replace(/^[^A-Za-z0-9]+(\[.*?\])?\s*/, '').trim().toLowerCase();
  }

  function _collectOwnedFeatNames(doc) {
    const owned = new Set();
    const add = (f) => {
      if (!f) return;
      const raw = typeof f === 'string' ? f : (f.name || f.featName || '');
      const k = _normFeatKey(raw);
      if (k) owned.add(k);
    };
    if (Array.isArray(doc?.feats)) doc.feats.forEach(add);
    if (Array.isArray(doc?.levelProgression)) {
      doc.levelProgression.forEach(r => {
        if (r && r.active !== false && Array.isArray(r.feats)) r.feats.forEach(add);
      });
    }
    if (root.RuleEngine && typeof root.RuleEngine.getGrantedFeatEntries === 'function') {
      try { root.RuleEngine.getGrantedFeatEntries(doc).forEach(add); } catch (_e) { /* safe fallback */ }
    }
    return owned;
  }

  function _notifyWarn(title, msg) {
    if (typeof root.showToast === 'function') {
      root.showToast(`${title}: ${msg}`, 'warning');
    } else if (typeof root.showDiceTopToast === 'function') {
      root.showDiceTopToast({ icon: '⚠️', title, breakdown: _escHtml(msg), total: 'Blocked' });
    }
  }

  function _rerenderAfterDispatch() {
    if (root.Sheet && root.Sheet.play && typeof root.Sheet.play.scheduleRender === 'function') {
      root.Sheet.play.scheduleRender({ dirty: ['offense', 'all'] });
    } else if (typeof root.refreshCalmSheet === 'function') {
      root.refreshCalmSheet();
    } else if (typeof root.updateUI === 'function') {
      root.updateUI();
    }
  }

  function _getCurrentDoc() {
    if (root.CharStore && typeof root.CharStore.getDoc === 'function') return root.CharStore.getDoc();
    return root.character || null;
  }

  function _getCurrentDerived(doc) {
    if (root.CharStore) {
      if (typeof root.CharStore.getSheet === 'function') {
        const s = root.CharStore.getSheet();
        if (s) return s;
      }
      if (typeof root.CharStore.getState === 'function') {
        const st = root.CharStore.getState();
        if (st && st.sheet) return st.sheet;
      }
    }
    if (doc && root.RuleEngine && typeof root.RuleEngine.deriveSheet === 'function') {
      try { return root.RuleEngine.deriveSheet(doc); } catch (_e) { return null; }
    }
    return null;
  }

  function _formatOutcomeReason(outcome) {
    if (!outcome || !outcome.status) return 'Action rejected.';
    switch (outcome.status) {
      case 'insufficient_resource': return `Not enough remaining (${outcome.current}/${outcome.max}).`;
      case 'allocation_exceeds_max': return `Allocation (${outcome.total}) exceeds max (${outcome.max}).`;
      case 'temp_feat_limit_exceeded': return `Temp feat limit reached (max ${outcome.maxActive}).`;
      case 'temp_feat_duplicate': return `Feat already active or owned: ${outcome.feat || ''}`;
      case 'temp_feat_not_combat': return `Not a Combat feat: ${outcome.feat || ''}`;
      case 'ruleset_unsupported': return 'Unsupported for the active ruleset.';
      default: return String(outcome.status).replace(/_/g, ' ');
    }
  }

  function _dispatchPf1(action, okStatuses) {
    if (!root.CharStore || typeof root.CharStore.dispatch !== 'function') return null;
    root.CharStore.dispatch(action);
    const out = typeof root.CharStore.getLastOutcome === 'function' ? root.CharStore.getLastOutcome() : null;
    if (out && Array.isArray(okStatuses) && !okStatuses.includes(out.status)) {
      _notifyWarn('PF1e Action', _formatOutcomeReason(out));
      return out;
    }
    _rerenderAfterDispatch();
    return out;
  }

  function registerActions(actionsApi) {
    if (!actionsApi || typeof actionsApi.register !== 'function') return;

    actionsApi.register('pf1ui:pool-adjust', (_el, data) => {
      const poolId = String(data?.poolId || '').trim();
      const op = String(data?.op || 'spend').trim().toLowerCase();
      if (!poolId) return;
      const payload = { poolId, op, amount: Number(data?.amount) || 1 };
      if (data?.max !== undefined && data.max !== '') payload.max = Number(data.max);
      if (data?.startVal !== undefined && data.startVal !== '') payload.startVal = Number(data.startVal);
      _dispatchPf1(
        { type: 'combat/adjustResourcePool', payload, meta: { label: `PF1 Pool ${poolId} (${op})` } },
        ['resource_adjusted']
      );
    });

    actionsApi.register('pf1ui:pool-allocate', (_el, data) => {
      const doc = _getCurrentDoc();
      if (!doc) return;
      const derived = _getCurrentDerived(doc);
      const poolId = String(data?.poolId || 'res-mental-focus').trim();
      const school = String(data?.school || '').trim().toLowerCase();
      const delta = Number(data?.delta) || 0;
      if (!school || !delta) return;
      const prev = Object.assign({}, (doc.resourceAllocations && doc.resourceAllocations[poolId]) || {});
      const curVal = Math.max(0, Math.floor(Number(prev[school]) || 0));
      const nextVal = Math.max(0, curVal + delta);
      if (nextVal === curVal) return;
      prev[school] = nextVal;
      const maxVal = Number(data?.max ?? derived?.occultist?.maxFocus);
      const payload = { poolId, allocations: prev };
      if (Number.isFinite(maxVal)) payload.max = maxVal;
      _dispatchPf1(
        { type: 'combat/allocateResourcePool', payload, meta: { label: `Allocate Mental Focus (${school})` } },
        ['resource_allocated']
      );
    });

    actionsApi.register('pf1ui:temp-feat-toggle', (_el, data) => {
      const doc = _getCurrentDoc();
      if (!doc) return;
      const featName = String(data?.featName || '').trim();
      if (!featName) return;
      const targetKey = _normFeatKey(featName);
      const cur = Array.isArray(doc?.tempOverlays?.feats) ? doc.tempOverlays.feats : [];
      const exists = cur.some(f => _normFeatKey(typeof f === 'string' ? f : f?.name) === targetKey);
      const next = exists
        ? cur.filter(f => _normFeatKey(typeof f === 'string' ? f : f?.name) !== targetKey)
        : cur.concat([{ name: featName, category: 'Combat', temporary: true, source: 'Martial Flexibility' }]);
      _dispatchPf1(
        { type: 'combat/setTempFeats', payload: { feats: next, clear: next.length === 0 }, meta: { label: `Martial Flexibility (${featName})` } },
        ['temp_feats_set', 'temp_feats_cleared']
      );
    });

    actionsApi.register('pf1ui:temp-feat-clear', () => {
      _dispatchPf1(
        { type: 'combat/setTempFeats', payload: { clear: true }, meta: { label: 'Clear Martial Flexibility' } },
        ['temp_feats_cleared']
      );
    });

    actionsApi.register('pf1ui:persona-set', (_el, data) => {
      const spirit = String(data?.spirit || '').trim().toLowerCase();
      if (!spirit) return;
      const def = MEDIUM_SPIRITS.find(s => s.id === spirit);
      const name = def ? def.label : (spirit.charAt(0).toUpperCase() + spirit.slice(1));
      _dispatchPf1(
        { type: 'combat/setActivePersona', payload: { kind: 'medium_spirit', spirit, name }, meta: { label: `Channel Spirit (${name})` } },
        ['persona_updated']
      );
    });

    actionsApi.register('pf1ui:persona-inf', (_el, data) => {
      const delta = Number(data?.delta) || 0;
      if (!delta) return;
      const doc = _getCurrentDoc();
      const curSpirit = String(doc?.activePersona?.spirit || 'champion').trim().toLowerCase();
      const curName = doc?.activePersona?.name || (curSpirit.charAt(0).toUpperCase() + curSpirit.slice(1));
      _dispatchPf1(
        {
          type: 'combat/setActivePersona',
          payload: {
            kind: doc?.activePersona?.kind || 'medium_spirit',
            spirit: curSpirit,
            name: curName,
            influenceDelta: delta
          },
          meta: { label: `Spirit Influence (${delta > 0 ? '+' : ''}${delta})` }
        },
        ['persona_updated']
      );
    });

    actionsApi.register('pf1ui:persona-clear', () => {
      _dispatchPf1(
        { type: 'combat/setActivePersona', payload: { clear: true }, meta: { label: 'Clear Active Spirit' } },
        ['persona_cleared']
      );
    });

    actionsApi.register('pf1ui:firearm-broken', (_el, data) => {
      const weaponId = String(data?.weaponId || '').trim();
      const weaponName = String(data?.weaponName || '').trim();
      const rawBroken = data?.broken;
      const broken = rawBroken === 'true' ? true : (rawBroken === 'false' ? false : undefined);
      _dispatchPf1(
        { type: 'combat/toggleWeaponBroken', payload: { weaponId, weaponName, broken }, meta: { label: 'Toggle Firearm Broken' } },
        ['weapon_updated']
      );
    });
  }

  const adapter = {
    id: 'pf1',

    registerActions,

    resolveDefensiveCasting(doc, ctx = {}) {
      const lvl = Math.max(0, Number(ctx.spellLevel) || 0);
      const pf1Rs = _getPf1Ruleset(doc);
      const dc = (pf1Rs && typeof pf1Rs.calcDefensiveCastingDc === 'function') ? pf1Rs.calcDefensiveCastingDc(lvl) : (15 + (2 * lvl));
      const sc = doc?.spellcasting || {};
      const disc = String(ctx.slotSource || '').toLowerCase().trim();
      const csv = ctx.casterStatsView || _getCurrentDerived(doc)?.spells?.casterStatsView || null;
      let resolvedAbility = ctx.castingAbility ? String(ctx.castingAbility).toLowerCase().slice(0, 3) : '';
      if (!resolvedAbility) {
        if (disc === 'divine') {
          resolvedAbility = String(csv?.divStatKey || sc.divineStatKey || sc.divineAbility || 'wis').toLowerCase().slice(0, 3);
        } else if (disc === 'prepared') {
          resolvedAbility = String(csv?.prepStatKey || sc.prepStatKey || sc.preparedAbility || sc.statName || sc.ability || 'int').toLowerCase().slice(0, 3);
        } else if (disc === 'spontaneous') {
          resolvedAbility = String(csv?.spontStatKey || sc.spontStatKey || sc.statName || sc.ability || 'cha').toLowerCase().slice(0, 3);
        } else {
          resolvedAbility = String(sc.statName || sc.ability || csv?.divStatKey || csv?.prepStatKey || csv?.spontStatKey || 'int').toLowerCase().slice(0, 3);
        }
      }
      const resolvedAbiMod = Number.isFinite(Number(ctx.castingAbilityMod))
        ? Number(ctx.castingAbilityMod)
        : _abilityMod(doc?.abilities?.[resolvedAbility] ?? 10);
      let bonus = 0;
      if (pf1Rs && typeof pf1Rs.calcConcentrationBonus === 'function') {
        bonus = Number(pf1Rs.calcConcentrationBonus(doc, {
          cl: ctx.cl,
          castingAbility: resolvedAbility,
          castingAbilityMod: resolvedAbiMod,
          isThoughtSpell: Boolean(ctx.isThoughtSpell),
          centeredSelf: Boolean(ctx.centeredSelf)
        })) || 0;
      } else {
        const cl = Number.isFinite(Number(ctx.cl)) ? Number(ctx.cl) : (Number(sc.cl ?? doc?.casterLevel ?? doc?.level) || 0);
        bonus = cl + resolvedAbiMod;
      }
      return {
        dc,
        bonus,
        castingAbility: resolvedAbility,
        sourceLabel: `CL + ${resolvedAbility.toUpperCase()}`,
        hintText: `DC ${dc} • No AoO`,
        tooltip: 'Concentrate to avoid AoO (PF1e: DC 15 + 2 × Spell Level; 1d20 + CL + Casting Mod)'
      };
    },

    resolveOffHandPowerAttack(paVal) {
      // PF1e CRB p.131: off-hand weapons gain +0.5x Power Attack damage via paDamageForGrip('Off-Hand').
      return Number(paVal) || 0;
    },

    buildCombatChecks(_doc, derived, ctx = {}) {
      const ops = ctx.ops || {};
      const defOps = ctx.defOps || {};
      const featIds = ctx.featIds instanceof Set ? ctx.featIds : new Set();
      const fmt = typeof ctx.fmtSigned === 'function' ? ctx.fmtSigned : _fmtSigned;
      const getSkillInfo = typeof ctx.getCombatSkillInfo === 'function' ? ctx.getCombatSkillInfo : null;
      const man = (derived && derived.combat && derived.combat.maneuvers) || {
        cmb: 0,
        cmd: 10,
        cmdFlatFooted: 10,
        stability: 0,
        cmbAbiLabel: 'STR',
        sizeMod: 0
      };
      const baseCmb = Number(man.cmb) || 0;
      const baseCmd = Number(man.cmd) || 10;

      const bab = Number(derived?.bab ?? derived?.combat?.bab ?? ctx.bab ?? 0) || 0;
      const cmbAbiMod = Number(man.cmbAbiMod ?? man.strMod ?? ctx.strMod ?? 0) || 0;
      const cmbAbiLabel = String(man.cmbAbiLabel || 'STR');
      const cmdDexMod = Number(man.cmdDexMod ?? man.dexMod ?? 0) || 0;
      const cmbSizeMod = Number(man.sizeMod || 0);
      const cmbMisc = baseCmb - (bab + cmbAbiMod + cmbSizeMod);
      const cmbRows = [
        { label: 'Base Attack Bonus', value: fmt(bab), isNeg: bab < 0 },
        { label: cmbAbiLabel, value: fmt(cmbAbiMod), isNeg: cmbAbiMod < 0 },
        cmbSizeMod !== 0 ? { label: 'Special Size Modifier', value: fmt(cmbSizeMod), isNeg: cmbSizeMod < 0 } : null,
        cmbMisc !== 0 ? { label: 'Feats / Items / Buffs', value: fmt(cmbMisc), isNeg: cmbMisc < 0 } : null,
        { label: 'Total CMB', value: fmt(baseCmb), isTotal: true, isNeg: baseCmb < 0 }
      ].filter(Boolean);
      const cmdKnown = 10 + bab + cmbAbiMod + cmdDexMod + cmbSizeMod;
      const cmdMisc = baseCmd - cmdKnown;
      const cmdRows = [
        { label: 'Base DC', value: '10' },
        { label: 'Base Attack Bonus', value: fmt(bab), isNeg: bab < 0 },
        { label: cmbAbiLabel, value: fmt(cmbAbiMod), isNeg: cmbAbiMod < 0 },
        { label: 'Dexterity', value: fmt(cmdDexMod), isNeg: cmdDexMod < 0 },
        cmbSizeMod !== 0 ? { label: 'Special Size Modifier', value: fmt(cmbSizeMod), isNeg: cmbSizeMod < 0 } : null,
        cmdMisc !== 0 ? { label: 'Deflection / Dodge / Misc', value: fmt(cmdMisc), isNeg: cmdMisc < 0 } : null,
        { label: 'Total CMD', value: String(baseCmd), isTotal: true },
        { isNote: true, label: `Flat-Footed CMD: ${man.cmdFlatFooted}${Number(man.stability) > 0 ? ` · Stability +${man.stability}` : ''}` }
      ].filter(Boolean);

      const checks = [
        {
          key: 'cmb',
          name: 'CMB',
          bonus: baseCmb,
          spark: man.cmbAbiLabel ? `${man.cmbAbiLabel} · Size ${fmt(man.sizeMod || 0)}` : '',
          note: `Combat Maneuver Bonus (BAB + ${man.cmbAbiLabel || 'STR'} + Size)`,
          breakdownRows: cmbRows
        },
        {
          key: 'cmd',
          name: 'CMD',
          bonus: baseCmd,
          displayVal: String(baseCmd),
          rollable: false,
          spark: `FF ${man.cmdFlatFooted}${Number(man.stability) > 0 ? ` · Stab +${man.stability}` : ''}`,
          note: `Combat Maneuver Defense (Static DC · Flat-Footed ${man.cmdFlatFooted})`,
          breakdownRows: cmdRows
        }
      ];

      if (derived?.spells?.casterStatsView?.concentrationBonus !== undefined) {
        const cBonus = Number(derived.spells.casterStatsView.concentrationBonus) || 0;
        const cCl = Number(derived.spells.casterStatsView.concentrationCl ?? derived.spells.casterStatsView.primaryCl ?? 0) || 0;
        const cAbi = Number(derived.spells.casterStatsView.concentrationAbiMod ?? 0) || 0;
        const cMisc = cBonus - (cCl + cAbi);
        const hasCaster = Boolean(
          derived?.spells?.casterStatsView?.classesStatus &&
          Object.values(derived.spells.casterStatsView.classesStatus).some(Boolean)
        );
        if (hasCaster) {
          checks.push({
            key: 'concentration',
            name: 'Conc',
            bonus: cBonus,
            rollSubtitle: 'Concentration Check',
            spark: 'CL + Mod',
            note: 'Concentration check (Caster Level + Casting Ability Modifier)',
            breakdownRows: (cCl || cAbi) ? [
              { label: 'Caster Level', value: fmt(cCl) },
              { label: 'Casting Ability', value: fmt(cAbi), isNeg: cAbi < 0 },
              cMisc !== 0 ? { label: 'Feats / Items / Misc', value: fmt(cMisc), isNeg: cMisc < 0 } : null,
              { label: 'Total Concentration', value: fmt(cBonus), isTotal: true, isNeg: cBonus < 0 }
            ].filter(Boolean) : [
              { label: 'Total Concentration', value: fmt(cBonus), isTotal: true, isNeg: cBonus < 0 }
            ]
          });
        }
      }

      const maneuvers = [
        { key: 'trip', name: 'Trip', featId: 'feat-improved-trip', opKey: 'trip' },
        { key: 'grapple', name: 'Grapple', featId: 'feat-improved-grapple', opKey: 'grapple' },
        { key: 'sunder', name: 'Sunder', featId: 'feat-improved-sunder', opKey: 'sunder' },
        { key: 'bullRush', name: 'Bull Rush', featId: 'feat-improved-bull-rush', opKey: 'bullRush', altKey: 'bullrush' },
        { key: 'disarm', name: 'Disarm', featId: 'feat-improved-disarm', opKey: 'disarm' },
        { key: 'overrun', name: 'Overrun', featId: 'feat-improved-overrun', opKey: 'overrun' },
        { key: 'dirtyTrick', name: 'Dirty Trick', featId: 'feat-improved-dirty-trick', opKey: 'dirtyTrick' },
        { key: 'drag', name: 'Drag', featId: 'feat-improved-drag', opKey: 'drag' },
        { key: 'reposition', name: 'Reposition', featId: 'feat-improved-reposition', opKey: 'reposition' },
        { key: 'steal', name: 'Steal', featId: 'feat-improved-steal', opKey: 'steal' }
      ];

      maneuvers.forEach(m => {
        const manTotal = (man.cmbByManeuver && Number.isFinite(Number(man.cmbByManeuver[m.key])))
          ? Number(man.cmbByManeuver[m.key])
          : baseCmb;
        const opBonus = Number(ops[m.opKey] ?? (m.altKey ? ops[m.altKey] : 0)) || 0;
        const extra = (manTotal !== baseCmb) ? (manTotal - baseCmb) : opBonus;
        const totalBonus = baseCmb + extra;
        if (featIds.has(m.featId) || extra !== 0) {
          checks.push({
            key: m.key,
            name: m.name,
            bonus: totalBonus,
            spark: extra > 0 ? `CMB ${fmt(baseCmb)} · +${extra} Feat` : `CMB ${fmt(baseCmb)}`,
            note: `CMB vs target CMD; Improved ${m.name} avoids AoO`,
            breakdownRows: [
              { label: 'Base CMB', value: fmt(baseCmb), isNeg: baseCmb < 0 },
              extra !== 0 ? { label: `${m.name} Modifier`, value: fmt(extra), isNeg: extra < 0 } : null,
              { label: `Total ${m.name} CMB`, value: fmt(totalBonus), isTotal: true, isNeg: totalBonus < 0 }
            ].filter(Boolean)
          });
        }
      });

      if (featIds.has('feat-improved-feint')) {
        checks.push({
          key: 'feint',
          name: 'Feint (Bluff)',
          bonus: Number(getSkillInfo?.('Bluff')?.total || 0),
          spark: 'Move Action',
          note: 'Bluff vs 10 + BAB + WIS or 10 + Sense Motive; Move action w/ Improved Feint'
        });
      }

      const cmdLabels = {
        bullRush: 'Bull Rush',
        dirtyTrick: 'Dirty Trick',
        grapple: 'Grapple',
        trip: 'Trip',
        disarm: 'Disarm',
        sunder: 'Sunder',
        overrun: 'Overrun',
        drag: 'Drag',
        reposition: 'Reposition',
        steal: 'Steal'
      };
      const cmdEntries = new Map();
      if (man.cmdByManeuver && typeof man.cmdByManeuver === 'object') {
        Object.entries(man.cmdByManeuver).forEach(([k, val]) => {
          const delta = Number(val) - baseCmd;
          if (Number.isFinite(delta) && delta > 0) cmdEntries.set(k, delta);
        });
      }
      Object.entries(defOps).forEach(([k, v]) => {
        const n = Number(v) || 0;
        const normKey = k === 'bullrush' ? 'bullRush' : k;
        if (n > 0 && !cmdEntries.has(normKey)) cmdEntries.set(normKey, n);
      });
      cmdEntries.forEach((n, k) => {
        const label = cmdLabels[k] || (k.charAt(0).toUpperCase() + k.slice(1));
        checks.push({
          key: `cmd_${k}`,
          name: `CMD vs ${label}`,
          bonus: baseCmd + n,
          displayVal: String(baseCmd + n),
          rollable: false,
          spark: `+${n} vs ${label}`,
          note: `Static CMD vs enemy ${label} maneuver`,
          breakdownRows: [
            { label: 'Base CMD', value: String(baseCmd) },
            { label: `vs ${label} Bonus`, value: fmt(n) },
            { label: `Total CMD vs ${label}`, value: String(baseCmd + n), isTotal: true }
          ]
        });
      });

      return checks;
    },

    formatSkillBreakdownMeta(item, doc, _derived) {
      const abMod = _abilityMod(doc?.abilities?.[item?.stat] || 10);
      const ranks = Number(item?.ranks) || 0;
      const misc = Number(item?.misc) || 0;
      const acpVal = Number(item?.acpVal) || 0;
      const buffMod = Number(item?.buffMod) || 0;
      const trainedBonus = (item?.isClass && ranks >= 1) ? 3 : 0;
      // evaluateSkillBonus already includes 'Class Skill (Trained) +3' inside item.buffMod; avoid double-counting!
      const alreadyInBuff = trainedBonus > 0 && (
        Array.isArray(item?.buffBreakdown)
          ? item.buffBreakdown.some(b => /class skill/i.test(String(b)))
          : false
      );
      const itemBuffsTotal = (alreadyInBuff ? (buffMod - trainedBonus) : buffMod) + misc;
      const subtitle = `${item?.isClass ? '★ Class Skill (1 pt/rank · +3 trained)' : 'Skill (1 pt/rank)'}${item?.untrained === false ? ' · Trained Only' : ''}`;
      const extraRows = trainedBonus > 0 ? [{ label: 'Class Skill Bonus', value: '+3' }] : [];
      return {
        subtitle,
        classSkillTrainedBonus: trainedBonus,
        extraRows,
        itemBuffsTotal,
        swimDoubleAcp: false,
        total: ranks + abMod + trainedBonus + itemBuffsTotal + acpVal
      };
    },

    renderPlayClassMechanicsHtml(doc, derived) {
      if (!doc) return '';
      const blocks = [];

      const panelStyle = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:30px;height:auto;padding:6px 10px;border-radius:6px;background:var(--calm-inset);border:1px solid var(--calm-border);font-size:11.5px;font-weight:600;color:var(--calm-text);white-space:normal;cursor:default;max-width:100%;box-sizing:border-box;';

      // 1. Kineticist Burn (canonical pool id: res-burn)
      const kin = derived?.kineticist || null;
      const hasKin = Boolean(kin && kin.active) || (doc?.resourcePools?.['res-burn'] !== undefined && _hasClass(doc, /\bkineticist\b/i));
      if (hasKin) {
        const maxBurn = Number(kin?.maxBurn ?? Math.max(0, 3 + _abilityMod(doc?.abilities?.con ?? 10))) || 0;
        const curBurn = Math.max(0, Math.min(maxBurn, Number(kin?.currentBurn ?? doc?.resourcePools?.['res-burn'] ?? 0) || 0));
        const nlFloor = Number(kin?.nonlethalFloor ?? 0);
        const ovAtk = Number(kin?.overflow?.attack ?? 0);
        const ovDmg = Number(kin?.overflow?.damage ?? 0);
        const meta = ovAtk > 0 ? `NL ${nlFloor} · +${ovAtk}/+${ovDmg}` : (nlFloor > 0 ? `NL ${nlFloor}` : 'Overflow 0');
        blocks.push(`
          <div data-pf1-panel="kineticist" style="${panelStyle}">
            <span class="calm-inline-trigger" style="cursor:default;">🔥 Burn</span>
            <span class="calm-check-val calm-num">${_escHtml(curBurn)}/${_escHtml(maxBurn)}</span>
            <span class="calm-mm-badge calm-num">${_escHtml(meta)}</span>
            <button type="button" class="calm-mini-toggle" data-action="pf1ui:pool-adjust" data-pool-id="res-burn" data-op="spend" data-max="${_escAttr(maxBurn)}" data-start-val="0" title="Remove 1 Burn" ${curBurn <= 0 ? 'disabled' : ''}>−</button>
            <button type="button" class="calm-mini-toggle" data-action="pf1ui:pool-adjust" data-pool-id="res-burn" data-op="regain" data-max="${_escAttr(maxBurn)}" data-start-val="0" title="Accept 1 Burn" ${curBurn >= maxBurn ? 'disabled' : ''}>+</button>
            <button type="button" class="calm-mini-toggle" data-action="pf1ui:pool-adjust" data-pool-id="res-burn" data-op="reset" data-max="${_escAttr(maxBurn)}" data-start-val="0" title="Reset Burn (Full Rest)">↺</button>
          </div>
        `);
      }

      // 2. Occultist Mental Focus (canonical allocation id: res-mental-focus)
      const occ = derived?.occultist || null;
      if (occ && occ.active) {
        const maxFocus = Number(occ.maxFocus) || 1;
        const allocTotal = Number(occ.allocatedTotal) || 0;
        const rawAlloc = (doc?.resourceAllocations && doc.resourceAllocations['res-mental-focus']) || {};
        const schoolKeys = Array.from(new Set([
          ...Object.keys(occ.schools || {}),
          ...Object.keys(rawAlloc)
        ]));
        if (schoolKeys.length === 0) schoolKeys.push('abjuration', 'transmutation');
        const schoolBtns = schoolKeys.map(sk => {
          const pts = Math.max(0, Math.floor(Number(occ.schools?.[sk]?.points ?? rawAlloc[sk] ?? 0)));
          const lbl = OCCULTIST_SCHOOL_LABELS[sk] || (sk.charAt(0).toUpperCase() + sk.slice(1, 4));
          return `
            <span class="calm-mm-chip" style="display:inline-flex;align-items:center;gap:4px;cursor:default;">
              <span>${_escHtml(lbl)}</span>
              <span class="calm-mm-badge calm-num">${_escHtml(pts)}</span>
              <button type="button" class="calm-mini-toggle" style="padding:0 5px;" data-action="pf1ui:pool-allocate" data-pool-id="res-mental-focus" data-school="${_escAttr(sk)}" data-delta="-1" data-max="${_escAttr(maxFocus)}" title="Remove 1 Focus from ${_escAttr(lbl)}" ${pts <= 0 ? 'disabled' : ''}>−</button>
              <button type="button" class="calm-mini-toggle" style="padding:0 5px;" data-action="pf1ui:pool-allocate" data-pool-id="res-mental-focus" data-school="${_escAttr(sk)}" data-delta="1" data-max="${_escAttr(maxFocus)}" title="Add 1 Focus to ${_escAttr(lbl)}" ${allocTotal >= maxFocus ? 'disabled' : ''}>+</button>
            </span>
          `;
        }).join('');
        blocks.push(`
          <div data-pf1-panel="occultist" style="${panelStyle}">
            <span class="calm-inline-trigger" style="cursor:default;">🔮 Focus</span>
            <span class="calm-check-val calm-num">${_escHtml(allocTotal)}/${_escHtml(maxFocus)}</span>
            ${schoolBtns}
          </div>
        `);
      }

      // 3. Brawler Martial Flexibility (tempOverlays.feats)
      const tempFeats = Array.isArray(doc?.tempOverlays?.feats) ? doc.tempOverlays.feats : [];
      if (_hasClass(doc, /\bbrawler\b/i) || tempFeats.length > 0) {
        const owned = _collectOwnedFeatNames(doc);
        const activeKeys = new Set(tempFeats.map(f => _normFeatKey(typeof f === 'string' ? f : f?.name)));
        const activeChips = tempFeats.map(f => {
          const nm = String(typeof f === 'string' ? f : (f?.name || '')).trim();
          if (!nm) return '';
          return `<button type="button" class="calm-mm-chip active" data-action="pf1ui:temp-feat-toggle" data-feat-name="${_escAttr(nm)}" title="Remove temporary feat"><span>✓ ${_escHtml(nm)}</span></button>`;
        }).join('');
        const quickChips = QUICK_FLEX_FEATS
          .filter(nm => !owned.has(_normFeatKey(nm)) && !activeKeys.has(_normFeatKey(nm)))
          .map(nm => `<button type="button" class="calm-mm-chip" data-action="pf1ui:temp-feat-toggle" data-feat-name="${_escAttr(nm)}" title="Add temporary Combat feat"><span>+ ${_escHtml(nm)}</span></button>`)
          .join('');
        blocks.push(`
          <div data-pf1-panel="brawler" style="${panelStyle}">
            <span class="calm-inline-trigger" style="cursor:default;">🥋 Flex</span>
            ${activeChips}${quickChips}
            ${tempFeats.length > 0 ? '<button type="button" class="calm-mini-toggle" data-action="pf1ui:temp-feat-clear" title="Clear temporary feats">Clear</button>' : ''}
          </div>
        `);
      }

      // 4. Medium Spirit Persona (doc.activePersona)
      const ap = derived?.activePersona || (doc?.activePersona?.active ? doc.activePersona : null);
      if (_hasClass(doc, /\bmedium\b/i) || Boolean(ap && ap.active)) {
        const activeSpirit = String(ap?.spirit || '').toLowerCase();
        const inf = Math.max(0, Math.min(6, Math.floor(Number(ap?.influence ?? doc?.activePersona?.influence ?? 0) || 0)));
        const risk = Boolean(ap?.npcControlRisk || inf >= 6);
        const spiritBtns = MEDIUM_SPIRITS.map(s =>
          `<button type="button" class="calm-mm-chip${activeSpirit === s.id ? ' active' : ''}" data-action="pf1ui:persona-set" data-spirit="${_escAttr(s.id)}">${_escHtml(s.label)}</button>`
        ).join('');
        blocks.push(`
          <div data-pf1-panel="medium" style="${panelStyle}">
            <span class="calm-inline-trigger" style="cursor:default;">👻 Spirit</span>
            <span class="calm-check-val calm-num">${_escHtml(ap?.name || 'None')} · Inf ${_escHtml(inf)}/6</span>
            ${risk ? '<span class="calm-mm-badge" style="color:#f43f5e;">NPC Risk</span>' : ''}
            <button type="button" class="calm-mini-toggle" data-action="pf1ui:persona-inf" data-delta="-1" title="Decrease Influence" ${inf <= 0 ? 'disabled' : ''}>−</button>
            <button type="button" class="calm-mini-toggle" data-action="pf1ui:persona-inf" data-delta="1" title="Increase Influence" ${inf >= 6 ? 'disabled' : ''}>+1 Inf</button>
            ${ap?.active ? '<button type="button" class="calm-mini-toggle" data-action="pf1ui:persona-clear" title="Clear Spirit">Clear</button>' : ''}
            <div style="display:flex;flex-wrap:wrap;gap:4px;width:100%;">${spiritBtns}</div>
          </div>
        `);
      }

      // 5. Alchemist Bombs (derived.alchemist)
      const alch = derived?.alchemist || null;
      if (alch && alch.bombs && Number(alch.level) >= 1) {
        const maxBombs = Math.max(1, Number(alch.bombs.maxPerDay) || 1);
        const rawCur = doc?.resourcePools?.['res-alchemist-bombs'];
        const curBombs = Number.isFinite(Number(rawCur)) ? Math.max(0, Math.min(maxBombs, Math.floor(Number(rawCur)))) : maxBombs;
        const dmg = String(alch.bombs.damageFormula || '1d6');
        blocks.push(`
          <div data-pf1-panel="alchemist" style="${panelStyle}">
            <span class="calm-inline-trigger" style="cursor:default;">💣 Bomb</span>
            <span class="calm-check-val calm-num">${_escHtml(dmg)} · ${_escHtml(curBombs)}/${_escHtml(maxBombs)}</span>
            <span class="calm-mm-badge calm-num">DC ${_escHtml(alch.bombs.dc ?? 10)}</span>
            <button type="button" class="calm-mini-toggle" data-action="pf1ui:pool-adjust" data-pool-id="res-alchemist-bombs" data-op="spend" data-max="${_escAttr(maxBombs)}" data-start-val="${_escAttr(maxBombs)}" title="Use 1 Bomb" ${curBombs <= 0 ? 'disabled' : ''}>Use</button>
          </div>
        `);
      }

      // 6. Compact status badges: Firearm (interactive Broken/Clear), Grit/Panache, Arcanist, Hunter
      const pf1Rs = _getPf1Ruleset(doc);
      if (pf1Rs && typeof pf1Rs.evaluateFirearmProfile === 'function') {
        const activeWepName = String(doc?.activeWeapon || '').toLowerCase();
        const weps = Array.isArray(doc?.weapons) ? doc.weapons : [];
        const wep = weps.find(w => w && ((doc?.activeWeaponId && w.id === doc.activeWeaponId) || (activeWepName && String(w.name || '').toLowerCase() === activeWepName)))
          || weps.find(w => w && pf1Rs.evaluateFirearmProfile(w));
        const fp = wep ? pf1Rs.evaluateFirearmProfile(wep) : null;
        if (fp && fp.isFirearm) {
          const brkBadge = fp.isBroken ? '<span class="calm-mm-badge" style="color:#f43f5e;">⚠️ Broken (−2)</span>' : '';
          const brkBtnLbl = fp.isBroken ? 'Clear Broken' : 'Misfire!';
          blocks.push(`<div data-pf1-panel="firearm" style="${panelStyle}"><span class="calm-inline-trigger" style="cursor:default;">🔫 ${_escHtml(wep.name || 'Firearm')}</span><span class="calm-mm-badge calm-num">Touch ${_escHtml(fp.touchRangeLimitFt)}ft · Misfire 1–${_escHtml(fp.misfireMax)}</span>${brkBadge}<button type="button" class="calm-mini-toggle" data-action="pf1ui:firearm-broken" data-weapon-id="${_escAttr(wep.id || '')}" data-weapon-name="${_escAttr(wep.name || '')}" data-broken="${fp.isBroken ? 'false' : 'true'}" title="Toggle Firearm Broken Condition">${_escHtml(brkBtnLbl)}</button></div>`);
        }
      }
      const gp = derived?.gritPanache || ((pf1Rs && typeof pf1Rs.resolveGritPanache === 'function') ? pf1Rs.resolveGritPanache(doc) : null);
      if (gp && gp.active) {
        const gpMax = Math.max(1, Number(gp.max) || 1);
        const rawGpCur = doc?.resourcePools?.[gp.poolId];
        const gpCur = Number.isFinite(Number(rawGpCur)) ? Math.max(0, Math.min(gpMax, Math.floor(Number(rawGpCur)))) : gpMax;
        const gpIcon = gp.kind === 'panache' ? '⚔️' : '🎯';
        blocks.push(`<div data-pf1-panel="grit" style="${panelStyle}"><span class="calm-inline-trigger" style="cursor:default;">${gpIcon} ${_escHtml(gp.label || 'Grit')}</span><span class="calm-check-val calm-num">${_escHtml(gpCur)}/${_escHtml(gpMax)}</span><button type="button" class="calm-mini-toggle" data-action="pf1ui:pool-adjust" data-pool-id="${_escAttr(gp.poolId)}" data-op="spend" data-max="${_escAttr(gpMax)}" data-start-val="${_escAttr(gpMax)}" title="Spend 1 ${_escAttr(gp.label || 'Grit')}" ${gpCur <= 0 ? 'disabled' : ''}>−</button><button type="button" class="calm-mini-toggle" data-action="pf1ui:pool-adjust" data-pool-id="${_escAttr(gp.poolId)}" data-op="regain" data-max="${_escAttr(gpMax)}" data-start-val="${_escAttr(gpMax)}" title="Regain 1 ${_escAttr(gp.label || 'Grit')}" ${gpCur >= gpMax ? 'disabled' : ''}>+</button></div>`);
      }
      if (pf1Rs && typeof pf1Rs.resolveArcanistCasting === 'function') {
        const arc = pf1Rs.resolveArcanistCasting(doc);
        if (arc && arc.active && arc.reservoir) {
          blocks.push(`<div data-pf1-panel="arcanist" style="${panelStyle}"><span class="calm-inline-trigger" style="cursor:default;">✨ Reservoir</span><span class="calm-mm-badge calm-num">${_escHtml(arc.reservoir.dailyStart)}/${_escHtml(arc.reservoir.max)}</span></div>`);
        }
      }
      if (pf1Rs && typeof pf1Rs.resolveHunterFocus === 'function') {
        const hun = pf1Rs.resolveHunterFocus(doc, Array.isArray(doc?.companions) ? doc.companions[0] : null);
        if (hun && hun.active) {
          blocks.push(`<div data-pf1-panel="hunter" style="${panelStyle}"><span class="calm-inline-trigger" style="cursor:default;">🐾 Focus</span><span class="calm-mm-badge calm-num">+${_escHtml(hun.statBonus)} (Tier ${_escHtml(hun.tier)})</span></div>`);
        }
      }

      if (blocks.length === 0) return '';
      return `
        <div class="calm-checks-section" id="pf1-class-mechanics-strip">
          <span class="calm-sec-label">PF1e Class Mechanics</span>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:stretch;width:100%;">
            ${blocks.join('')}
          </div>
        </div>
      `;
    }
  };

  const reg = _getRegistry();
  if (reg && typeof reg.register === 'function') {
    reg.register('pf1', adapter);
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = adapter;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
