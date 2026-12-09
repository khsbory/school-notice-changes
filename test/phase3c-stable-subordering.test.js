import assert from 'node:assert/strict';
import test from 'node:test';
import { compareChangedSentences, compareReadingOrder } from '../src/changed-sentences.js';

const change = (sentence) => [2, 3].map((count) => sentence.replaceAll('#', count));
const notices = (pairs, separator) => [0, 1].map((edition) =>
  pairs.flatMap((pair, index) => [pair[edition], `고정 안내 ${index}입니다.`]).join(separator));
const originalText = (card) => card.original.map(({ text }) => text).join(' ');

test('tier 1 starts with written audiences exclusive to the selection in both editions', () => {
  const mixed = [
    change('2학년과 4학년은 연필을 #개 받습니다.'),
    ['2학년 1반은 지우개를 2개 받습니다.', '2학년 3반은 지우개를 3개 받습니다.'],
    ['2학년은 줄자를 2개 받습니다.', '5학년은 줄자를 3개 받습니다.'],
    ['2학년은 공책을 2개 받습니다.', '4학년 또는 해당 학급은 공책을 3개 받습니다.'],
    ['2학년은 붓을 2개 받습니다.', '전교생은 붓을 3개 받습니다.'],
    change('2학년은 표찰을 받고 2학년 3반은 연습장을 #개 받습니다.'),
    change('2학년 및 2학년 3반은 도장을 #개 받습니다.'),
  ];
  const exclusive = [
    change('2학년 1반은 수첩을 #개 받습니다.'),
    change('2학년은 상자를 #개 받습니다.'),
    change('2학년은 별관으로 가며 2학년 1반은 주머니를 #개 받습니다.'),
  ];
  const pairs = [...mixed.slice(0, 2), exclusive[0], ...mixed.slice(2), ...exclusive.slice(1)];
  for (const separator of [' ', '\n']) {
    const source = notices(pairs, separator);
    for (const editions of [source, source.toReversed()]) {
      const { defaultCards, otherGradeCards } = compareReadingOrder(...editions, 2, 1);
      const side = editions === source ? 0 : 1;
      assert.deepEqual(defaultCards.map(({ tier }) => tier), pairs.map(() => 1));
      assert.deepEqual(defaultCards.map(originalText), [...exclusive, ...mixed].map((pair) => pair[side]));
      assert.deepEqual(otherGradeCards, []);
    }
  }
});

test('tier 2 starts with explicit schoolwide audiences in stable order across editions', () => {
  const unspecified = change('모자는 #개입니다.');
  const ambiguouslyWritten = change('전교생 또는 해당 학급은 운동화를 #개 받습니다.');
  const schoolwide = [
    change('전교는 패드를 #개 받습니다.'),
    change('전학년이 열쇠를 #개 받습니다.'),
    ['우산을 2개 받습니다.', '전 학년만 우산을 3개 받습니다.'],
    change('5학년은 별관으로 가며 전교생은 동전을 #개 받습니다.'),
  ];
  const pairs = [unspecified, schoolwide[0], ambiguouslyWritten, ...schoolwide.slice(1)];
  for (const separator of [' ', '\n']) {
    const source = notices(pairs, separator);
    for (const editions of [source, source.toReversed()]) {
      const { defaultCards, otherGradeCards } = compareReadingOrder(...editions, 2, 1);
      const side = editions === source ? 0 : 1;
      assert.deepEqual(defaultCards.map(({ tier }) => tier), pairs.map(() => 2));
      assert.deepEqual(defaultCards.map(originalText),
        [...schoolwide, unspecified, ambiguouslyWritten].map((pair) => pair[side]));
      assert.deepEqual(otherGradeCards, []);
    }
  }
});

test('tier 2 keeps incidental schoolwide mentions and inherited scope in their original bucket', () => {
  const pairs = [
    change('표찰은 #장입니다.'),
    change('전교 방송은 #시에 시작합니다.'),
    change('전교 회의에 가방을 #개 가져옵니다.'),
    change('정문에서 전교 방송을 #분 동안 듣습니다.'),
    change('전 학년은 동전을 #개 받습니다.'),
  ];
  for (const separator of [' ', '\n']) {
    const source = notices(pairs, separator).map((edition, index) =>
      [edition, '[전교생]', `대기 시간은 ${index + 2}분입니다.`].join(separator));
    const { defaultCards, otherGradeCards } = compareReadingOrder(...source, 2, 1);
    assert.deepEqual(defaultCards.map(({ tier }) => tier), [...pairs, null].map(() => 2));
    assert.deepEqual(defaultCards.map(originalText), [
      pairs.at(-1)[0], ...pairs.slice(0, -1).map(([text]) => text), '대기 시간은 2분입니다.',
    ]);
    assert.deepEqual(otherGradeCards, []);
  }
});

test('tier bucketing preserves grouped spans, exact offsets, flags and tier 3 order', () => {
  const pairs = [
    change('🧤 장갑은 #켤레입니다. 🧵 실은 #개입니다.'),
    change('6학년은 카드를 #장 받습니다.'),
    change('2~4학년은 연필을 #자루 받습니다.'),
    change('2학년 1반은 비가 오면 상자를 #개 받습니다.'),
    ['', '전교생은 주머니를 3개 받습니다.'],
    change('5학년은 도장을 #개 받습니다.'),
  ];
  for (const separator of [' ', '\n', '\r\n']) {
    const source = notices(pairs, separator);
    const { defaultCards, otherGradeCards } = compareReadingOrder(...source, 2, 1);
    assert.deepEqual(defaultCards.map(({ tier, audienceUnspecified }) => [tier, audienceUnspecified]),
      [[1, false], [1, false], [2, false], [2, true]]);
    assert.deepEqual(defaultCards.map(originalText), [pairs[3][0], pairs[2][0], '', pairs[0][0]]);
    assert.deepEqual(otherGradeCards.map(originalText), [pairs[1][0], pairs[5][0]]);
    assert.ok(otherGradeCards.every(({ tier, audienceUnspecified }) => tier === 3 && !audienceUnspecified));

    const historical = new Set([1, 2, 5, 6].flatMap((grade) =>
      compareChangedSentences(...source, grade, 1).cards.map((card) => JSON.stringify(card))));
    const cards = [...defaultCards, ...otherGradeCards];
    assert.equal(cards.length, historical.size);
    assert.deepEqual(new Set(cards.map(({ tier, audienceUnspecified, ...card }) => JSON.stringify(card))), historical);
    for (const [edition, side] of ['original', 'revised'].entries()) {
      const spans = cards.flatMap((card) => card[side]);
      assert.equal(new Set(spans.map(({ id }) => id)).size, spans.length);
      for (const span of spans) {
        assert.equal(span.text, source[edition].slice(span.start, span.end));
        for (const { text, start, end } of span.highlights) {
          assert.equal(text, source[edition].slice(start, end));
        }
      }
    }
  }
});
