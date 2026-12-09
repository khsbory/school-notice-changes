import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { evaluatePhase3, evaluateReadingOrder as evaluate } from '../evaluator/phase3-score.js';
const counts = ({ numerator, denominator }) => [numerator, denominator];
const answer = (index, grades, kind = 'time') => ({
  original_idx: [index], revised_idx: [index], audience: { grades, classes: 'all' }, kind, note: '',
});
const pair = {
  id: 'mixed', original: ['🕒 오전 9시입니다.', '빨간 표찰입니다.'], revised: ['🕒 오전 10시입니다.', '파란 표찰입니다.'],
  changes: [answer(0, [2]), answer(1, [5], 'other'), answer(1, [5], 'place')],
};
const control = { id: 'control', original: ['변경 없습니다.'], revised: ['변경 없습니다.'], changes: [] };

function card(edition, index) {
  return Object.fromEntries(['original', 'revised'].map((side) => {
    const text = pair[side][index];
    const start = index === 0 ? 0 : pair[side][0].length + 1;
    return [side, edition[side] ? [{ side, start, end: start + text.length, text }] : []];
  }));
}

test('G1 and G2 use exact default evidence, G3 counts mixed cards and controls, G4 uses only the first card', () => {
  const compare = (original, revised, grade, room) => {
    if (original === control.original[0]) return { defaultCards: [], otherGradeCards: [] };
    const both = { original, revised };
    const related = card(both, 0);
    const unrelated = card(both, 1);
    if (grade !== 2) return { defaultCards: [], otherGradeCards: [related, unrelated] };
    if (room === 1) {
      const mixed = Object.fromEntries(Object.keys(both).map((side) => [side, [...related[side], ...unrelated[side]]]));
      return { defaultCards: [mixed, unrelated, mixed], otherGradeCards: [] };
    }
    return { defaultCards: [unrelated, card({ original }, 0)], otherGradeCards: [card({ revised }, 0)] };
  };
  for (const separator of [' ', '\n']) {
    const report = evaluate({ pairs: [pair, control] }, { separator, compare });
    assert.deepEqual(counts(report.metrics.G1), [3, 4]);
    assert.deepEqual(counts(report.metrics.G2), [3, 8]);
    assert.deepEqual(counts(report.metrics.G3), [4, 24]);
    assert.deepEqual(counts(report.metrics.G4), [1, 4]);
    assert.equal(report.passesThresholds, false);
    assert.deepEqual(report.pairs[0].ungroundedAnnotations, []);
    const empty = report.pairs[1].metrics;
    assert.deepEqual(Object.values(empty).map(({ rate }) => rate), [null, null, 0, null]);
  }
});

test('unmatched annotations are flagged separately and an empty default cannot earn G4', () => {
  const unchanged = { ...control, changes: [answer(0, [2])] };
  const report = evaluate({ pairs: [unchanged] });
  assert.deepEqual(report.pairs[0].ungroundedAnnotations, [
    { index: 0, missing: ['original:0', 'revised:0'] },
  ]);
  assert.deepEqual(counts(report.metrics.G1), [2, 2]);
  assert.deepEqual(counts(report.metrics.G4), [0, 2]);
});

test('partial and wrong-side evidence cannot earn G1, G2 or first-card credit', () => {
  const compare = (original, revised) => {
    const exact = card({ original, revised }, 0);
    const partial = { ...exact.original[0], start: 3, text: exact.original[0].text.slice(3) };
    const wrongSide = { ...exact.revised[0], side: 'original' };
    return { defaultCards: [{ original: [partial], revised: [wrongSide] }, exact],
      otherGradeCards: [card({ original, revised }, 1)] };
  };
  const report = evaluate({ pairs: [pair] }, { compare });
  assert.deepEqual(counts(report.metrics.G1), [2, 4]);
  assert.deepEqual(counts(report.metrics.G2), [4, 8]);
  assert.deepEqual(counts(report.metrics.G4), [0, 4]);
  assert.equal(report.pairs[0].selections[2].unexpectedDefaultSpans.length, 2);
});

test('reading order probes written class groups with attached particles in either raw edition', () => {
  const original = ['7반도 참고.', '11·12반에한해서는 참고.', '17반장과 18반도움.'];
  const revised = ['8반에는 참고.', '13~15반까지는 참고.', '19반장과 20반에서는요원.'];
  for (const separator of [' ', '\n']) {
    for (const [before, after] of [[original, revised], [revised, original]]) {
      const data = { pairs: [{ id: 'written', original: before, revised: after, changes: [] }] };
      const expected = [1, 2, 7, 8, 11, 12, 13, 15];
      const report = evaluate(data, { separator }).pairs[0];
      assert.deepEqual(report.classes, expected);
      assert.equal(report.selections.length, 6 * expected.length);
      assert.deepEqual(evaluatePhase3(data, { separator }).pairs[0].classes, [1, 2]);
    }
  }
});

test('productive class particles add the failing first-card selection to G4 in either edition', () => {
  for (const separator of [' ', '\n']) {
    for (const suffix of ['', '도', '에는', '은', '만', '에한해서는', '에게만은', '으로부터는', '에까지도',
      '에만은', '만으로도', '장', '도움', '에서는요원']) {
      const namedClass = !['장', '도움', '에서는요원'].includes(suffix);
      const old = ['1·2반 참고.', `7반${suffix} 별관으로 갑니다.`, '2학년은 오전 9시에 모입니다.'];
      const revised = [old[0], '2학년은 오전 10시에 모입니다.'];
      for (const [before, after] of [[old, revised], [revised, old]]) {
        const change = { ...answer(0, [2]), original_idx: [before.length - 1], revised_idx: [after.length - 1] };
        const synthetic = { id: 'first-card', original: before, revised: after, changes: [change] };
        const compare = (original, revised, grade, room) => {
          const relevant = grade === 2 && room !== 7;
          const last = (text, side, rows) => {
            const value = rows.at(-1);
            const start = text.length - value.length;
            return [{ side, start, end: text.length, text: value }];
          };
          const evidence = { original: last(original, 'original', before), revised: last(revised, 'revised', after) };
          return { defaultCards: relevant ? [evidence] : [], otherGradeCards: relevant ? [] : [evidence] };
        };
        const report = evaluate({ pairs: [synthetic] }, { separator, compare });
        assert.deepEqual(counts(report.metrics.G4), [3, namedClass ? 4 : 3], suffix);
        assert.equal(report.passesThresholds, !namedClass, suffix);
        assert.deepEqual(report.pairs[0].classes, namedClass ? [1, 2, 3, 7] : [1, 2, 3], suffix);
        if (namedClass) {
          const named = report.pairs[0].selections.find(({ grade, classNumber }) => grade === 2 && classNumber === 7);
          assert.deepEqual(counts(named.metrics.G4), [0, 1], suffix);
        }
      }
    }
  }
});

test('the reading-order engine can retain exact recall while the added class probe lowers G4', () => {
  const original = ['1·2반 참고.', '2학년 7반에한해서는 별관으로 갑니다.', '2학년은 오전 9시에 모입니다.'];
  const revised = [original[0], '2학년은 오전 10시에 모입니다.'];
  for (const separator of [' ', '\n']) {
    for (const [before, after] of [[original, revised], [revised, original]]) {
      const change = { ...answer(0, [2]), original_idx: [before.length - 1], revised_idx: [after.length - 1] };
      const report = evaluate({ pairs: [{ id: 'first-card', original: before, revised: after, changes: [change] }] },
        { separator });
      assert.deepEqual(counts(report.metrics.G4), [3, 4]);
      const named = report.pairs[0].selections.find(({ grade, classNumber }) => grade === 2 && classNumber === 7);
      assert.deepEqual(counts(named.metrics.G4), [0, 1]);
      assert.deepEqual(counts(named.metrics.G2), [2, 2]);
    }
  }
});

test('standalone external CLI scores both layouts from one explicit JSON file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'phase3c-score-'));
  const file = join(dir, 'synthetic.json');
  const selected = { ...pair, original: ['2학년은 오전 9시에 집합합니다.'],
    revised: ['2학년은 오전 10시에 집합합니다.'], changes: [answer(0, [2])] };
  const run = (...args) => spawnSync(process.execPath, ['evaluator/cli.js', '--reading-order-json', ...args], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8',
  });
  try {
    writeFileSync(file, JSON.stringify({ pairs: [selected, control] }));
    const result = run(file);
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    for (const layout of [report, report.newline]) {
      assert.deepEqual(Object.values(layout.metrics).map(counts), [[0, 2], [4, 4], [0, 24], [2, 2]]);
      assert.equal(layout.passesThresholds, true);
    }
    assert.equal(run().status, 1);
    assert.equal(run(file, file).status, 1);
  } finally {
    unlinkSync(file);
    rmdirSync(dir);
  }
});
