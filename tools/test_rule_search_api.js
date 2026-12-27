#!/usr/bin/env node
'use strict';

/**
 * Unit tests for `api/rule-search.js` multi-ruleset filtering (`dnd35` & `pf1`).
 */
const assert = require('assert');
const handler = require('../api/rule-search.js');

async function runRuleSearchApiTests() {
  const startMs = Date.now();
  let passed = 0;

  const check = (cond, msg) => {
    assert(cond, msg);
    passed++;
  };

  // 1. Ruleset search configs
  const pf1Cfg = handler.getRulesetSearchConfig('pf1');
  check(pf1Cfg && pf1Cfg.includeDomains.includes('aonprd.com') && pf1Cfg.includeDomains.includes('d20pfsrd.com'), 'PF1 must allow aonprd.com and d20pfsrd.com');
  check(!pf1Cfg.includeDomains.includes('d20srd.org'), 'PF1 must NOT include d20srd.org');
  check(handler.getRulesetSearchConfig('pf99') === null, 'Unknown ruleset must return null config');

  // 2. Query prefix
  const pf1Query = handler.buildSearchQuery('Fireball', 'Spell', 'pf1');
  check(pf1Query.startsWith('Pathfinder 1e') && !/3\.5/.test(pf1Query), `Unexpected PF1 query: ${pf1Query}`);

  // 3. URL allow/deny rules under PF1
  check(handler.isAllowedDetailUrl('https://aonprd.com/SpellDisplay.aspx?ItemName=Fireball', 'Spell', 'pf1') === true, 'aonprd.com SpellDisplay must be allowed for PF1');
  check(handler.isAllowedDetailUrl('https://www.d20pfsrd.com/magic/all-spells/f/fireball/', 'Spell', 'pf1') === true, 'd20pfsrd.com core spell must be allowed for PF1');
  check(handler.isAllowedDetailUrl('https://www.d20pfsrd.com/magic/3rd-party/fireball/', 'Spell', 'pf1') === false, '/3rd-party/ must be blocked for PF1');
  check(handler.isAllowedDetailUrl('https://www.d20pfsrd.com/extras/optional/fireball/', 'Spell', 'pf1') === false, '/extras/ must be blocked for PF1');
  check(handler.isAllowedDetailUrl('https://www.d20srd.org/srd/spells/fireball.htm', 'Spell', 'pf1') === false, 'd20srd.org must be blocked under PF1');
  check(handler.isAllowedDetailUrl('https://2e.aonprd.com/Spells.aspx?ID=119', 'Spell', 'pf1') === false, '2e.aonprd.com must be blocked under PF1');
  check(handler.isAllowedDetailUrl('https://sfrpg.aonprd.com/SpellDisplay.aspx?ItemName=Fireball', 'Spell', 'pf1') === false, 'sfrpg.aonprd.com must be blocked under PF1');
  check(handler.isAllowedDetailUrl('https://aonprd.com/SpellDisplay.aspx?ItemName=Fireball', 'Spell', 'dnd35') === false, 'aonprd.com must be blocked under dnd35');

  // 4. Handler returns HTTP 400 on unknown ruleset
  let statusCode = 0;
  let jsonBody = null;
  const mockRes = {
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(body) { jsonBody = body; return this; },
    end() { return this; }
  };
  await handler({
    method: 'POST',
    headers: { 'x-tavily-api-key': 'tvly-test-key' },
    body: { query: 'Fireball', category: 'Spell', ruleset: 'pf99' }
  }, mockRes);
  check(statusCode === 400 && jsonBody && jsonBody.ok === false, `Expected HTTP 400 for unknown ruleset, got ${statusCode}: ${JSON.stringify(jsonBody)}`);

  // 5. Handler passes PF1 include_domains to upstream fetch
  let capturedBody = null;
  const origFetch = handler._fetchImpl;
  handler._fetchImpl = async (_url, opts) => {
    capturedBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          { title: 'Fireball', url: 'https://www.d20pfsrd.com/magic/3rd-party/fireball/', content: '3rd party noise fireball' },
          { title: 'Fireball', url: 'https://aonprd.com/SpellDisplay.aspx?ItemName=Fireball', content: 'Evocation [fire] Level: sorcerer/wizard 3 Casting Time: 1 standard action' }
        ]
      })
    };
  };
  try {
    statusCode = 0;
    jsonBody = null;
    await handler({
      method: 'POST',
      headers: { 'x-tavily-api-key': 'tvly-test-key' },
      body: { query: 'Fireball', category: 'Spell', ruleset: 'pf1' }
    }, mockRes);
    check(statusCode === 200 && jsonBody && jsonBody.ok === true, `Expected HTTP 200 for PF1 search, got ${statusCode}`);
    check(Array.isArray(capturedBody.include_domains) && capturedBody.include_domains.includes('aonprd.com') && capturedBody.include_domains.includes('d20pfsrd.com'), 'PF1 request must pass aonprd.com & d20pfsrd.com');
    check(jsonBody.results.length === 1 && jsonBody.results[0].domain === 'aonprd.com', `PF1 results must filter out /3rd-party/: ${JSON.stringify(jsonBody.results)}`);
  } finally {
    handler._fetchImpl = origFetch;
  }

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  runRuleSearchApiTests()
    .then(r => console.log(`✅ Rule Search API tests: ${r.passed}/${r.passed} PASSED (${r.elapsedMs}ms)`))
    .catch(err => {
      console.error('❌ Rule Search API test failed:', err);
      process.exit(1);
    });
}

module.exports = { runRuleSearchApiTests };
