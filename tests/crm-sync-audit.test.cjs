const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const html = readFileSync(join(__dirname, '../case-studies/crm-sync-audit-demo.html'), 'utf8');
const moduleContext = { exports: {} };
runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], { module: moduleContext });
const { run, scenarios } = moduleContext.exports;

for (const [key, total, id, finding] of [
  ['duplicate', 690000, 'D-1042', 'Duplicate'],
  ['invalid', 315000, 'D-1067', 'Missing'],
  ['timeout', 375000, 'D-1091', 'Missing'],
]) {
  test(`${key}: seeded discrepancy and guarded reconciliation`, () => {
    const result = run(key);
    assert.equal(result.baseline.total, total);
    assert.equal(result.baseline.findings.length, 1);
    assert.equal(result.baseline.findings[0].id, id);
    assert.equal(result.baseline.findings[0].issue, finding);
    assert.equal(result.guarded.total, result.source);
    assert.equal(result.guarded.findings.length, 0);
  });
}

test('all events succeed and totals match, but the selectable offset case must block sign-off', () => {
  assert.match(html, /<button[^>]+data-case="offset"/, 'equal-total case is not selectable');
  assert.ok(scenarios.offset);
  const result = run('offset');
  assert.equal(result.source, 450000);
  assert.equal(result.baseline.total, result.source);
  assert.ok(result.baseline.logs.every(entry => entry.code === 'posted'));
  for (const phase of [result.baseline, result.guarded]) {
    assert.equal(phase.total, result.source);
    assert.deepEqual(Array.from(phase.findings, row => [row.id, row.issue]), [
      ['D-1091', 'Missing'], ['D-9000', 'Unexpected'],
    ]);
    assert.equal(phase.decision, 'blocked');
  }
});
