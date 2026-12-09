import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluatePhase3 } from '../evaluator/phase3-score.js';
import { compareChangedSentences as compare } from '../src/changed-sentences.js';

const sides = ['original', 'revised'];
const shown = (before, after, grade, room = 1) => compare(before, after, grade, room).cards
  .flatMap((card) => sides.flatMap((side) => card[side].map(({ text }) => text)));

test('locative cohort modifiers interrupt inherited scope and direct declarations still restrict', () => {
  for (const [before, after] of [
    ['1학년 교실 앞에서 만납니다.', '1학년 교실 뒤에서 만납니다.'],
    ['3반 도서관 입구에서 기다립니다.', '3반 도서관 옆에서 기다립니다.'],
  ]) assert.deepEqual(shown(before, after, 2), [before, after]);
  for (const separator of [' ', '\n']) {
    const heading = '[5학년]' + separator;
    const before = '1학년 사물함 근처에서 준비합니다.';
    const after = '1학년 사물함 안쪽에서 준비합니다.';
    assert.deepEqual(shown(heading + before, heading + after, 5), [before, after]);
    assert.deepEqual(shown(heading + before, heading + after, 1), [before, after]);
  }
  for (const prefix of ['1학년은 ', '1학년 학생만 ', '1학년 학생 ', '1학년 내일 ', '대상: 1학년 ']) {
    assert.deepEqual(shown(prefix + '교실 앞에서 만납니다.', prefix + '교실 뒤에서 만납니다.', 2), []);
  }
});

test('a corresponding inline scope switch cannot expose a neighboring same-grade deletion', () => {
  const mine = '1학년은 북을 칩니다.';
  const next = '2학년은 북을 칩니다.';
  assert.deepEqual(shown(mine + ' 1학년은 그림을 그립니다.', next, 2), [mine, next]);
  const unrelated = '2학년은 그림을 그립니다.';
  assert.deepEqual(shown(unrelated + ' ' + mine, next, 1), [mine, next]);
});

test('coordinated audiences and explicit uncertain labels supersede stale scope', () => {
  for (const connector of [' 혹은 ', ' 또는 ', '/', ' 및 ']) {
    const before = '1학년' + connector + '2학년은 체육관에 모입니다.';
    const after = before.replace('체육관', '강당');
    assert.deepEqual(shown(before, after, 2), [before, after]);
    assert.deepEqual(shown(before, after, 3), []);
  }
  for (const [separator, label] of [['\n', '대상: 일부 학생'], ['\r\n', '참가 대상：해당 학급'], [' ', '신청 대상: 일부 학급']]) {
    const prefix = ' [1학년]' + separator + label + separator;
    assert.deepEqual(shown(prefix + '강당에서 만납니다.', prefix + '도서관에서 만납니다.', 2).map((row) =>
      row.replace(label + ' ', '')), ['강당에서 만납니다.', '도서관에서 만납니다.']);
  }
  const uncertain = (room) => '1학년 혹은 해당 학급은 ' + room + '에 모입니다.';
  assert.deepEqual(shown(uncertain('체육관'), uncertain('강당'), 6), [uncertain('체육관'), uncertain('강당')]);
});

test('isolated rewrites pair across audiences without borrowing from adjacent sections', () => {
  const before = '1학년은 체육관에 모입니다.';
  const after = '2학년은 강당에 집결합니다.';
  for (const [prefix, suffix] of [['', ''], ['같은 안내입니다. ', ' 같은 마무리입니다.']]) {
    assert.deepEqual(shown(prefix + before + suffix, prefix + after + suffix, 1), [before, after]);
    assert.deepEqual(shown(prefix + before + suffix, prefix + after + suffix, 2), [before, after]);
    assert.deepEqual(shown(prefix + before + suffix, prefix + after + suffix, 3), []);
  }
  assert.deepEqual(shown(before + ' 4학년은 북을 칩니다.', after + ' 4학년은 피리를 붑니다.', 4),
    ['4학년은 북을 칩니다.', '4학년은 피리를 붑니다.']);
  const a = '[독서 안내]\n1학년은 그림책을 읽습니다.';
  const b = '[수영 안내]\n2학년은 물에 들어갑니다.';
  assert.deepEqual(shown(a, b, 2), ['[독서 안내]', '[수영 안내]', '2학년은 물에 들어갑니다.']);
});

test('highlights follow the sentence occurrence and recognize copular venues at UTF-16 offsets', () => {
  const before = '🧪 공책 3권과 지우개 2개를 받습니다. 연필 8자루를 받습니다. 장소는 강당입니다. 마무리는 확인입니다.';
  const after = '🧪 공책 8권과 지우개 2개를 챙깁니다. 연필 3자루를 받습니다. 장소는 도서관입니다. 마무리는 정리입니다.';
  const { cards } = compare(before, after, 3, 1);
  for (const [side, source, expected] of [
    ['original', before, [[['number', '3']], [['number', '8']], [['place', '강당']], []]],
    ['revised', after, [[['number', '8']], [['number', '3']], [['place', '도서관']], []]],
  ]) {
    assert.deepEqual(cards.flatMap((card) => card[side].map(({ highlights }) => highlights.map(({ kind, start, end, text }) => {
      assert.equal(source.slice(start, end), text);
      return [kind, text];
    }))), expected);
  }
  const old = '연필 8자루를 받습니다. 공책 3권을 받습니다.';
  const next = '공책 8권을 받습니다.';
  const deletion = compare(old, next, 3, 1).cards.flatMap(({ revised }) => revised);
  assert.deepEqual(deletion[0].highlights.map(({ text }) => text), ['8']);
});

test('compact sentence boundaries preserve embedded dates, decimals, addresses and links', () => {
  for (const prefix of [
    '문을 닫습니다.',
    '2026. 12. 10. 오후에 닫습니다.',
    '비율은 3.14입니다.',
    'https://school.example.org/a.b를 확인합니다.',
    '연락은 teacher@school.example.org로 합니다.',
    '주소는 https://school.example.org/a.b.',
  ]) {
    assert.deepEqual(shown(prefix + '강당에서 모입니다.', prefix + '도서관에서 모입니다.', 2),
      ['강당에서 모입니다.', '도서관에서 모입니다.']);
  }
  const numeric = (n) => '문을 닫습니다.비율은 ' + n + '입니다.';
  assert.deepEqual(shown(numeric('3.14'), numeric('2.25'), 1), ['비율은 3.14입니다.', '비율은 2.25입니다.']);
});

const change = (classes, bonus) => ({
  original_idx: [0], revised_idx: [0], kind: 'time', note: '',
  audience: { grades: [1, 2, 3, 4, 5, 6], classes }, ...(bonus && { bonus }),
});
const report = (pairs, compare) => evaluatePhase3({ pairs }, { compare });

test('class probes cover both source editions and stay stable when unrelated truth is added', () => {
  const pair = {
    id: 'source-classes', original: ['1, 7반은 연습합니다.'], revised: ['9007199254740991반은 발표합니다.'],
    changes: [change([1, 2])],
  };
  const unrelated = { id: 'unrelated', original: ['시간: 09:05'], revised: ['시간: 10:35'], changes: [change([23])] };
  const compare = (original, revised, grade, room) => ({
    cards: room === 7 ? [{ original: [{ side: 'original', start: 0, end: original.length, text: original }], revised: [] }] : [],
  });
  const [alone] = report([pair], compare).pairs;
  const [together] = report([pair, unrelated], compare).pairs;
  assert.deepEqual(together, alone);
  assert.deepEqual(alone.selections.slice(0, 5).map(({ classNumber }) => classNumber), [1, 2, 3, 7, 9007199254740991]);
  assert.equal(alone.selections.length, 30);
  assert.equal(alone.sentences.leaked, 6);
});

test('a span with the wrong edition is unexpected and cannot earn recall', () => {
  const pair = { id: 'wrong-side', original: ['동일.'], revised: ['동일.'], changes: [change('all')] };
  const { pairs: [{ selections: [selection] }] } = report([pair], () => ({
    cards: [{
      original: [{ side: 'revised', start: 0, end: 3, text: '동일.' }],
      revised: [{ side: 'revised', start: 0, end: 3, text: '동일.' }],
    }],
  }));
  assert.equal(selection.sentences.recalled, 1);
  assert.equal(selection.sentences.unexpected, 1);
  assert.deepEqual(selection.details.missing, ['original:0']);
});

test('perfect measured bonus precision is unverified when equally many emissions lack truth', () => {
  const measured = {
    id: 'measured', original: ['시간: 09:05'], revised: ['시간: 10:35'],
    changes: [change('all', { before: '09:05', after: '10:35' })],
  };
  const unmeasured = {
    id: 'unmeasured', original: ['시간: 11:05'], revised: ['시간: 12:35'], changes: [change('all')],
  };
  const result = report([measured, unmeasured]);
  assert.deepEqual(result.metrics.bonusPrecision, { numerator: 12, denominator: 12, rate: 1 });
  assert.deepEqual(result.bonus, { measured: 12, unmeasured: 12 });
  assert.equal(result.pairs[0].passesMeasuredBonus, true);
  assert.equal(result.passesMeasuredBonus, null);
});
