#!/usr/bin/env node
'use strict';

/**
 * 0-Token Ruleset Registry & Multi-Ruleset Isolation Unit Tests (`tools/test_ruleset_registry.js`)
 * Verifies manifest contracts, strict unknown/inactive rejection (no silent dnd35 downgrade),
 * canonical `ruleset` field unification, shared character factory, and RuleEngine plugin routing.
 */

const assert = require('assert');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function runRulesetRegistryTests() {
  const startMs = Date.now();
  const RulesetRegistry = require(path.join(ROOT, 'rulesets', 'registry.js'));
  const RuleEngine = require(path.join(ROOT, 'rule_engine.js'));
  let passed = 0;

  function check(name, fn) {
    fn();
    passed++;
  }

  // 1. listRulesets order & statuses
  check('listRulesets order and manifests', () => {
    const list = RulesetRegistry.listRulesets();
    assert.deepStrictEqual(list.map((r) => r.id), ['dnd35', 'pf1', 'pf2']);
    assert.strictEqual(list[0].status, 'active');
    assert.strictEqual(list[0].dbBasePath, 'database');
    assert.strictEqual(list[1].status, 'active');
    assert.strictEqual(list[1].name, 'PF1e');
    assert.strictEqual(list[1].fullName, 'PF1e (OGL 1.0a)');
    assert.strictEqual(list[1].shortLabel, 'PF1');
    assert.strictEqual(list[2].status, 'coming_soon');
    // Shallow clone safety
    list[0].status = 'mutated';
    assert.strictEqual(RulesetRegistry.getManifest('dnd35').status, 'active');
  });

  // 2. normalizeRuleset: no silent dnd35 downgrade on explicit unknown
  check('normalizeRuleset strict unknown rejection', () => {
    assert.strictEqual(RulesetRegistry.normalizeRuleset(''), 'dnd35');
    assert.strictEqual(RulesetRegistry.normalizeRuleset(null), 'dnd35');
    assert.strictEqual(RulesetRegistry.normalizeRuleset(undefined), 'dnd35');
    assert.strictEqual(RulesetRegistry.normalizeRuleset('', { allowLegacyDefault: false }), null);
    assert.strictEqual(RulesetRegistry.normalizeRuleset(null, { allowLegacyDefault: false }), null);
    assert.strictEqual(RulesetRegistry.normalizeRuleset(' DND35 '), 'dnd35');
    assert.strictEqual(RulesetRegistry.normalizeRuleset('PF1'), 'pf1');
    assert.strictEqual(RulesetRegistry.normalizeRuleset('pf2'), 'pf2');
    assert.strictEqual(RulesetRegistry.normalizeRuleset('5e'), null);
    assert.strictEqual(RulesetRegistry.normalizeRuleset('unknown'), null);
    assert.strictEqual(RulesetRegistry.isKnown('pf2'), true);
    assert.strictEqual(RulesetRegistry.isKnown('5e'), false);
    assert.strictEqual(RulesetRegistry.isActive('dnd35'), true);
    assert.strictEqual(RulesetRegistry.isActive('pf1'), true);
    assert.strictEqual(RulesetRegistry.isActive('pf2'), false);
  });

  // 3. resolveEntityRuleset: canonical `ruleset` beats legacy `rulesetId`
  check('resolveEntityRuleset canonical priority', () => {
    assert.strictEqual(RulesetRegistry.resolveEntityRuleset({}), 'dnd35');
    assert.strictEqual(RulesetRegistry.resolveEntityRuleset(null), 'dnd35');
    assert.strictEqual(RulesetRegistry.resolveEntityRuleset({}, { allowLegacyDefault: false }), null);
    assert.strictEqual(RulesetRegistry.resolveEntityRuleset({ rulesetId: 'pf1' }), 'pf1');
    assert.strictEqual(RulesetRegistry.resolveEntityRuleset({ ruleset: 'pf2', rulesetId: 'dnd35' }), 'pf2');
    assert.strictEqual(RulesetRegistry.resolveEntityRuleset({ ruleset: '5e' }), null);
  });

  // 4. assertCompatible matrix
  check('assertCompatible mismatch, inactive, and unknown checks', () => {
    const ok = RulesetRegistry.assertCompatible('dnd35', 'dnd35', { requireActive: true });
    assert.strictEqual(ok.ok, true);
    assert.strictEqual(ok.ruleset, 'dnd35');

    const mismatch = RulesetRegistry.assertCompatible('dnd35', 'pf2');
    assert.strictEqual(mismatch.ok, false);
    assert.strictEqual(mismatch.code, 'RULESET_MISMATCH');

    const inactive = RulesetRegistry.assertCompatible('pf2', 'pf2', { requireActive: true });
    assert.strictEqual(inactive.ok, false);
    assert.strictEqual(inactive.code, 'INACTIVE_RULESET');

    const unknown = RulesetRegistry.assertCompatible('dnd35', '5e');
    assert.strictEqual(unknown.ok, false);
    assert.strictEqual(unknown.code, 'UNKNOWN_RULESET');
  });

  // 5. createCleanCharacter factory
  check('createCleanCharacter canonical V3 & rejection on inactive/unknown', () => {
    const ch = RulesetRegistry.createCleanCharacter({ id: 'hero_1', name: 'Valeros', level: 3 });
    assert.strictEqual(ch.schemaVersion, 3);
    assert.strictEqual(ch.ruleset, 'dnd35');
    assert.strictEqual(ch.id, 'hero_1');
    assert.strictEqual(ch.name, 'Valeros');
    assert.strictEqual(ch.level, 3);
    assert.ok(ch.hp && typeof ch.hp.current === 'number');
    assert.ok(ch.ac && typeof ch.ac.total === 'number');
    assert.ok(ch.bodySlots && 'armor' in ch.bodySlots);
    assert.ok(Array.isArray(ch.customDb));
    assert.ok(ch.customEntries && typeof ch.customEntries === 'object');

    assert.throws(() => RulesetRegistry.createCleanCharacter({ name: 'Bad' }, 'pf2'), /not active/i);
    assert.throws(() => RulesetRegistry.createCleanCharacter({ name: 'Bad' }, '5e'), /Unknown ruleset/i);
  });

    // 6. RuleEngine.getRuleset / registerRuleset / getActiveRuleset
  check('RuleEngine getRuleset, registerRuleset, and getActiveRuleset isolation', () => {
    const defId = RulesetRegistry.DEFAULT_RULESET;
    assert.ok(RuleEngine.getRuleset(defId));
    assert.strictEqual(RuleEngine.getRuleset('pf2'), null);
    assert.strictEqual(RuleEngine.getRuleset('5e'), null);
    assert.strictEqual(RuleEngine.getRuleset(''), null);

    // Legacy empty character falls back to default active ruleset
    const legacyRs = RuleEngine.getActiveRuleset({});
    assert.ok(legacyRs && legacyRs.id === defId);

    // Explicit foreign or unknown ruleset must FAIL LOUDLY (never silently downgrade)
    let caughtPf2 = null;
    try { RuleEngine.getActiveRuleset({ ruleset: 'pf2' }); } catch (e) { caughtPf2 = e; }
    assert.ok(caughtPf2 && caughtPf2.code === 'UNSUPPORTED_RULESET');

    let caught5e = null;
    try { RuleEngine.getActiveRuleset({ ruleset: '5e' }); } catch (e) { caught5e = e; }
    assert.ok(caught5e && caught5e.code === 'UNSUPPORTED_RULESET');

    assert.strictEqual(RuleEngine.getActiveRuleset({ ruleset: 'pf2' }, { allowNull: true }), null);
    assert.strictEqual(RuleEngine.getActiveRuleset({ ruleset: '5e' }, { allowNull: true }), null);

    // Dynamic plugin registration & cleanup
    const mockPlugin = { id: 'mock_rs', name: 'Mock Ruleset', stackingBonusTypes: ['untyped'] };
    try {
      RuleEngine.registerRuleset(mockPlugin);
      assert.strictEqual(RuleEngine.getRuleset('mock_rs'), mockPlugin);
      assert.strictEqual(RuleEngine.getActiveRuleset({ ruleset: 'mock_rs' }), mockPlugin);
    } finally {
      delete RuleEngine.rulesets.mock_rs;
    }
    assert.strictEqual(RuleEngine.getRuleset('mock_rs'), null);
  });

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  const res = runRulesetRegistryTests();
  console.log(`✅ RulesetRegistry tests: ${res.passed}/${res.passed} PASSED (${res.elapsedMs}ms)`);
}

module.exports = { runRulesetRegistryTests };
