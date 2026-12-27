/**
 * Pluggable Sheet Ruleset UI Adapter Registry (`ui_rulesets/registry.js`)
 * Keeps the shared Calm sheet shell system-agnostic while letting each ruleset
 * (`dnd35`, `pf1`, future `pf2`) own its tactical checks, defensive casting math,
 * skill breakdown metadata, and ruleset-specific Play mechanics strip.
 */
(function (root) {
  'use strict';

  const CONTRACT_KEYS = Object.freeze([
    'id',
    'resolveDefensiveCasting',
    'resolveOffHandPowerAttack',
    'buildCombatChecks',
    'formatSkillBreakdownMeta',
    'renderPlayClassMechanicsHtml'
  ]);

  const _adapters = Object.create(null);
  const _registeredActionsFor = new Set();

  function register(id, adapter) {
    const key = String(id || '').trim().toLowerCase();
    if (!key || !adapter || typeof adapter !== 'object') {
      throw new Error('SheetRulesetUI.register requires (id, adapter)');
    }
    const missing = CONTRACT_KEYS.filter(k => !(k in adapter));
    if (missing.length > 0) {
      throw new Error(`SheetRulesetUI adapter "${key}" missing contract keys: ${missing.join(', ')}`);
    }
    _adapters[key] = adapter;
    return adapter;
  }

  function get(id) {
    const key = String(id || '').trim().toLowerCase();
    return _adapters[key] || null;
  }

  function resolveRulesetId(doc) {
    if (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function') {
      const rs = root.RuleEngine.getActiveRuleset(doc, { allowNull: true });
      if (rs && rs.id) return String(rs.id).toLowerCase();
      // Active engine explicitly rejected this document's ruleset (e.g. inactive `pf2`) — do not fall back to dnd35!
      if (doc && typeof doc === 'object' && ((doc.ruleset !== undefined && doc.ruleset !== null && String(doc.ruleset).trim() !== '') || (doc.rulesetId !== undefined && doc.rulesetId !== null && String(doc.rulesetId).trim() !== ''))) {
        return null;
      }
    }
    if (root.RulesetRegistry && typeof root.RulesetRegistry.resolveEntityRuleset === 'function') {
      const rsId = root.RulesetRegistry.resolveEntityRuleset(doc, { allowLegacyDefault: true });
      if (rsId) return String(rsId).toLowerCase();
    }
    return 'dnd35';
  }

  function getActive(doc) {
    const rsId = resolveRulesetId(doc);
    if (!rsId) return null;
    if (_adapters[rsId]) return _adapters[rsId];
    return null;
  }

  function listIds() {
    return Object.keys(_adapters);
  }

  function registerAllActions(actionsApi) {
    if (!actionsApi || typeof actionsApi.register !== 'function') return 0;
    let count = 0;
    Object.keys(_adapters).forEach(id => {
      if (_registeredActionsFor.has(id)) return;
      const adapter = _adapters[id];
      if (adapter && typeof adapter.registerActions === 'function') {
        adapter.registerActions(actionsApi);
        _registeredActionsFor.add(id);
        count++;
      }
    });
    return count;
  }

  const api = {
    CONTRACT_KEYS,
    register,
    get,
    getActive,
    listIds,
    registerAllActions
  };

  root.SheetRulesetUI = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
