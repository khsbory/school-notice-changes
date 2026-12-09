import assert from 'node:assert/strict';
import test from 'node:test';
import { readPhase3Development, readPhase3Regressions } from '../evaluator/input.js';
import { evaluatePhase3 } from '../evaluator/phase3-score.js';

const sides = ['original', 'revised'];
const span = (side, text, start) => ({ side, start, end: start + text.length, text });

function exactRows(side, text, rows, separator = ' ') {
  let start = 0;
  return rows.map((row) => {
    const evidence = span(side, row, start);
    assert.equal(text.slice(evidence.start, evidence.end), row);
    start = evidence.end + separator.length;
    return evidence;
  });
}

test('actual datasets reject hiding all, showing all, and leaking rows through separate cards', () => {
  for (const dataset of [readPhase3Development(), readPhase3Regressions()]) {
    for (const separator of [' ', '\n']) {
      const hidden = evaluatePhase3(dataset, { separator, compare: () => ({ cards: [] }) });
      assert.equal(hidden.metrics.relevantSentenceRecall.rate, 0);
      assert.equal(hidden.metrics.criticalChangesMissed.rate, 1);
      assert.equal(hidden.passesRegisteredMetrics, false);
      // Call order is pair then grade then class. Select the same pair using
      // its plain text, as a comparison function would have to do.
      for (const separate of [false, true]) {
        const allChanges = evaluatePhase3(dataset, { separator, compare(original, revised) {
          const pair = dataset.pairs.find((candidate) =>
            candidate.original.join(separator) === original && candidate.revised.join(separator) === revised);
          const card = Object.fromEntries(sides.map((side) => {
            const rows = exactRows(side, pair[side].join(separator), pair[side], separator);
            const indexes = new Set(pair.changes.flatMap((change) => change[side + '_idx']));
            return [side, [...indexes].map((index) => rows[index])];
          }));
          return { cards: separate ? sides.flatMap((side) => card[side].map((occurrence) =>
            ({ original: [], revised: [], [side]: [occurrence] }))) : [card] };
        } });
        assert.equal(allChanges.metrics.relevantSentenceRecall.rate, 1);
        assert.equal(allChanges.metrics.irrelevantSentenceRemoval.rate, 0);
        assert.equal(allChanges.passesRegisteredMetrics, false);
      }
    }
  }
});

test('only required side and exact occurrence count, including several spans on one side', () => {
  const pair = {
    id: 'offset-probe', original: ['🧪 출발.', '🧪 출발.'], revised: ['🐚 도착.', '한 줄 더.'],
    changes: [{
      original_idx: [1], revised_idx: [0, 1], kind: 'location', note: '',
      audience: { grades: [1], classes: [1] },
    }],
  };
  const report = (compare) => evaluatePhase3({ pairs: [pair] }, { compare });
  const fake = (original, revised) => (a, b, grade, room) => grade === 1 && room === 1
    ? { cards: [{ original, revised }], fullNotice: { original: a, revised: b } } : { cards: [] };
  const old = exactRows('original', pair.original.join(' '), pair.original);
  const next = exactRows('revised', pair.revised.join(' '), pair.revised);
  for (const compare of [
    fake([old[0]], next),
    fake([span('original', '출발.', old[1].start + 3)], next),
    fake([span('original', pair.original.join(' '), 0)], next),
    fake([old[1]], [next[0]]),
  ]) {
    const failed = report(compare);
    assert.equal(failed.metrics.criticalChangesMissed.numerator, 1);
    assert.equal(failed.metrics.relevantSentenceRecall.numerator, 2);
    assert.equal(failed.passesRegisteredMetrics, false);
  }
  const correct = report(fake([old[1]], next));
  assert.equal(correct.metrics.relevantSentenceRecall.numerator, 3);
  assert.equal(correct.metrics.criticalChangesMissed.numerator, 0);
  assert.equal(correct.passesRegisteredMetrics, true);
});

test('measurement with no coverage stays null and can never pass the registered metrics', () => {
  const result = evaluatePhase3({ pairs: [] });
  assert.ok(Object.values(result.metrics).every(({ numerator, denominator, rate }) =>
    numerator === 0 && denominator === 0 && rate === null));
  assert.equal(result.passesRegisteredMetrics, false);
  assert.equal(result.passesMeasuredBonus, null);
});

test('applicable bonus truth measures wrong or duplicate emissions and leaves unlabeled claims unmeasured', () => {
  const pair = {
    id: 'bonus-probe', original: ['시간: 09:05'], revised: ['시간: 10:35'],
    changes: [{
      original_idx: [0], revised_idx: [0], kind: 'time', note: '',
      audience: { grades: [5], classes: [1] }, bonus: { before: '09:05', after: '10:35' },
    }],
  };
  const card = {
    original: [span('original', pair.original[0], 0)], revised: [span('revised', pair.revised[0], 0)],
    bonus: { kind: 'time', before: '09:05', after: '10:35' },
  };
  const compare = (a, b, grade, room) => ({
    cards: grade === 5 && room === 1 ? [card, card, { ...card, bonus: { ...card.bonus, after: '11:35' } }] : [],
  });
  const measured = evaluatePhase3({ pairs: [pair] }, { compare });
  assert.deepEqual(measured.metrics.bonusPrecision, { numerator: 1, denominator: 3, rate: 1 / 3 });
  assert.equal(measured.passesMeasuredBonus, false);
  delete pair.changes[0].bonus;
  const unmeasured = evaluatePhase3({ pairs: [pair] }, { compare });
  assert.equal(unmeasured.bonus.unmeasured, 3);
  assert.equal(unmeasured.metrics.bonusPrecision.rate, null);
});
