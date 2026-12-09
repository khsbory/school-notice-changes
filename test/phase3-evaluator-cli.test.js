import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const cli = new URL('../evaluator/cli.js', import.meta.url);
const run = (...args) => spawnSync(process.execPath, ['evaluator/cli.js', ...args], {
  cwd: new URL('../', cli), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
});
const counts = ({ numerator, denominator }) => [numerator, denominator];

test('development scores the frozen Phase 3 pairs first and legacy regressions separately', () => {
  const result = run('--dev');
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.pairs?.length, 16);
  assert.equal(report.regressions?.pairs.length, 12);
  assert.equal(report.newlineSensitivity?.pairs.length, 16);
  assert.ok(report.newlineSensitivity.pairs.every(({ id, changedSelections }) =>
    id.startsWith('DEV3-') && Array.isArray(changedSelections)));
  // The fail-open audience rule exposes 80 annotated irrelevant spans in
  // Phase 3 development. Keep asserting the registered threshold result.
  for (const [part, selections, critical, relevant, removed, irrelevant, passes] of [
    [report, 198, 81, 194, 170, 250, false],
    [report.newlineSensitivity, 198, 81, 194, 170, 250, false],
    [report.regressions, 144, 19, 84, 324, 324, true],
    [report.regressions.newlineSensitivity, 144, 19, 84, 324, 324, true],
  ]) {
    const { criticalChangesMissed, relevantSentenceRecall, irrelevantSentenceRemoval, bonusPrecision } = part.metrics;
    assert.equal(part.pairs.flatMap((pair) => pair.selections).length, selections);
    assert.deepEqual(counts(criticalChangesMissed), [0, critical]);
    assert.deepEqual(counts(relevantSentenceRecall), [relevant, relevant]);
    assert.deepEqual(counts(irrelevantSentenceRemoval), [removed, irrelevant]);
    assert.deepEqual(counts(bonusPrecision), [0, 0]);
    assert.deepEqual(part.bonus, { measured: 0, unmeasured: 0 });
    assert.equal(part.passesMeasuredBonus, null);
    assert.equal(part.passesRegisteredMetrics, passes);
  }
  assert.deepEqual(report.pairs.find(({ id }) => id === 'DEV3-15').classes, [1, 2, 3]);
});

test('explicit synthetic JSON takes occurrence indexes and measures labeled bonus separately', () => {
  const dir = mkdtempSync(join(tmpdir(), 'notice-phase3-'));
  const file = join(dir, 'synthetic.json');
  const input = {
    pairs: [{
      id: 'synthetic-clock',
      original: ['[5학년 7반]', '시간: 09:05'],
      revised: ['[5학년 7반]', '시간: 10:35'],
      changes: [{
        original_idx: [1], revised_idx: [1], audience: { grades: [5], classes: [7] },
        kind: 'time', note: '', bonus: { before: '09:05', after: '10:35' },
      }],
    }],
  };
  try {
    writeFileSync(file, JSON.stringify(input));
    const result = run('--json', file);
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.deepEqual(counts(report.metrics.criticalChangesMissed), [0, 1]);
    assert.deepEqual(counts(report.metrics.relevantSentenceRecall), [2, 2]);
    assert.deepEqual(counts(report.metrics.irrelevantSentenceRemoval), [34, 34]);
    assert.deepEqual(counts(report.metrics.bonusPrecision), [1, 1]);
    assert.equal(report.passesMeasuredBonus, true);

    input.pairs[0].changes[0].revised_idx = [2];
    writeFileSync(file, JSON.stringify(input));
    const invalid = run('--json', file);
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, /revised_idx/u);
    assert.equal(run('--json').status, 1);
    assert.equal(run('--json', file, file).status, 1);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
