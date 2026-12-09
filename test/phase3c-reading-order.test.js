import assert from 'node:assert/strict';
import test from 'node:test';
import { readPhase3Development, readPhase3Regressions } from '../evaluator/input.js';
import { evaluatePhase3 } from '../evaluator/phase3-score.js';
import { compareChangedSentences, compareReadingOrder as compare } from '../src/changed-sentences.js';
const withoutTier = ({ tier, audienceUnspecified, ...card }) => card;
const change = (lead) => ['2', '3'].map((n) => lead + `표찰은 ${n}장입니다.`);

test('unknown, explicitly all-school and an ambiguous override have distinct provenance', () => {
  const sources = [
    ['', true],
    ['전교생은 ', false],
    ['[전 학년] ', true],
    ['[5학년] 보호자는 ', true],
    ['[5학년] 대상: 4학년 또는 해당 학급은 ', true],
  ];
  for (const [lead, unspecified] of sources) {
    const { defaultCards, otherGradeCards } = compare(...change(lead), 1, 1);
    assert.deepEqual(defaultCards.map((card) => [card.tier, card.audienceUnspecified]), [[2, unspecified]], lead);
    assert.deepEqual(otherGradeCards, []);
  }
});

test('explicit grade and class declarations form a union across both editions and bounded clauses', () => {
  const source = [2, 5].map((grade) =>
    `${grade}학년 2반은 별관으로 가며 3학년은 강당에서 대기합니다.`);
  for (const [grade, room] of [[2, 2], [3, 1], [5, 2]]) {
    const { defaultCards } = compare(...source, grade, room);
    assert.deepEqual(defaultCards.map(({ tier }) => tier), [1]);
    assert.deepEqual([defaultCards[0].original[0].text, defaultCards[0].revised[0].text], source);
  }
  assert.deepEqual(compare(...source, 5, 1).defaultCards.map(({ tier }) => tier), [2]);
  assert.deepEqual(compare(...source, 6, 1).otherGradeCards.map(({ tier }) => tier), [3]);
});

test('a union containing an explicit school-wide clause stays in tier 2', () => {
  const source = ['강당', '도서관'].map((place) =>
    `5학년은 별관으로 가며 전교생은 ${place}에서 대기합니다.`);
  for (const grade of [2, 5]) {
    const { defaultCards, otherGradeCards } = compare(...source, grade, 1);
    assert.deepEqual(defaultCards.map(({ tier, audienceUnspecified }) => [tier, audienceUnspecified]), [[2, false]]);
    assert.deepEqual(otherGradeCards, []);
  }
});

test('written grade ranges and classes retain same-grade changes in default for other classes', () => {
  const source = ['2', '3'].map((n) => `2~4학년 2·4반은 표찰을 ${n}장 받습니다.`);
  for (const [grade, room, tier] of [[2, 2, 1], [3, 4, 1], [4, 7, 2], [5, 2, 3]]) {
    const { defaultCards, otherGradeCards } = compare(...source, grade, room);
    assert.deepEqual([...defaultCards, ...otherGradeCards].map((card) =>
      [card.tier, card.audienceUnspecified]), [[tier, false]]);
    assert.equal(defaultCards.length, Number(tier < 3));
  }
});

test('a grade band without grade numbers cannot prove a different grade', () => {
  for (const lead of ['[고학년] ', '저학년은 ']) {
    for (const grade of [1, 6]) {
      const { defaultCards, otherGradeCards } = compare(...change(lead), grade, 1);
      assert.deepEqual(defaultCards.map(({ tier, audienceUnspecified }) => [tier, audienceUnspecified]), [[2, true]]);
      assert.deepEqual(otherGradeCards, []);
    }
  }
});

test('a sound selected edition outranks an ambiguous edition, and event inheritance stays in default', () => {
  const source = ['2학년은 표찰을 2장 받습니다.', '5학년 또는 희망자는 표찰을 3장 받습니다.'];
  for (const editions of [source, source.toReversed()]) {
    const cards = compare(...editions, 2, 1).defaultCards;
    assert.deepEqual(cards.map(({ tier, audienceUnspecified }) => [tier, audienceUnspecified]), [[1, true]]);
    assert.deepEqual([cards[0].original[0].text, cards[0].revised[0].text], editions);
  }
  for (const layout of [' ', '\n']) {
    const followed = ['강당', '도서관'].map((place) =>
      ['2~3학년은 유리 공예 체험을 합니다.', `해당 체험은 ${place}에서 합니다.`].join(layout));
    assert.deepEqual(compareChangedSentences(...followed, 6, 1).cards, []);
    assert.deepEqual(compare(...followed, 6, 1).defaultCards.map(({ tier, audienceUnspecified }) =>
      [tier, audienceUnspecified]), [[2, true]]);
  }
});

test('an inferred override cannot lend its grade to a following unlabeled row', () => {
  const source = change('5학년 모형 전시 운영합니다. 2학년은 전시판을 가져옵니다. ');
  const { defaultCards, otherGradeCards } = compare(...source, 6, 1);
  assert.deepEqual(otherGradeCards, []);
  assert.deepEqual(defaultCards.map(({ tier, audienceUnspecified }) => [tier, audienceUnspecified]), [[2, true]]);
});

test('a grade clause cannot prove the audience of a coordinated clause with a separate subject', () => {
  for (const lead of [
    '5학년은 모형을 받고 추첨팀은 ',
    '[5학년] 모형을 받고 추첨팀은 ',
    '5학년은 모형을 받고, 그리고 추첨팀은 ',
    '5학년은 모형을 받고,추첨팀은 ',
  ]) {
    const source = change(lead);
    for (const grade of [2, 5]) {
      const { defaultCards, otherGradeCards } = compare(...source, grade, 1);
      assert.deepEqual(otherGradeCards, [], lead);
      assert.deepEqual(defaultCards.map(({ tier, audienceUnspecified }) =>
        [tier, audienceUnspecified]), [[2, true]], lead);
    }
  }
});

test('a detached adjunct can precede the independent topic of a coordinated clause', () => {
  for (const lead of [
    '5학년은 표찰을 받고, 내일부터 정문은 ',
    '[5학년] 표찰을 받고 내일부터 정문은 ',
    '5학년은 표찰을 받고, 오전 점검 이후 정문은 ',
  ]) {
    const source = [8, 9].map((hour) => `${lead}오전 ${hour}시에 개방합니다.`);
    const { defaultCards, otherGradeCards } = compare(...source, 2, 1);
    assert.deepEqual(otherGradeCards, [], lead);
    assert.deepEqual(defaultCards.map(({ tier, audienceUnspecified }) => [tier, audienceUnspecified]), [[2, true]]);
    for (const [index, side] of ['original', 'revised'].entries()) {
      const [span] = defaultCards[0][side];
      assert.equal(span.text, source[index].replace(/^\[5학년\] /u, ''));
      assert.equal(span.text, source[index].slice(span.start, span.end));
    }
  }

  for (const lead of ['5학년은 ', '5학년은 표찰을 받고, 내일부터 ',
    '5학년은 별관으로 가며 6학년은 ']) {
    const source = [8, 9].map((hour) => `${lead}오전 ${hour}시에 모입니다.`);
    const { defaultCards, otherGradeCards } = compare(...source, 2, 1);
    assert.deepEqual(defaultCards, [], lead);
    assert.deepEqual(otherGradeCards.map(({ tier, audienceUnspecified }) => [tier, audienceUnspecified]), [[3, false]]);
  }

  for (const lead of ['5학년 교실은 ', '5학년 안내판을 ']) {
    const { defaultCards, otherGradeCards } = compare(...[8, 9].map((hour) =>
      `${lead}오전 ${hour}시에 점검합니다.`), 2, 1);
    assert.deepEqual(otherGradeCards, [], lead);
    assert.deepEqual(defaultCards.map(({ tier, audienceUnspecified }) => [tier, audienceUnspecified]), [[2, true]]);
  }
});

test('all change groups survive, with stable order, exact UTF-16 evidence, highlights and flags', () => {
  const sections = (n) => [
    '[6학년]', `6학년은 🧤 장갑을 ${n}켤레 받습니다.`,
    '[준비 안내]', `비가 오면 표찰은 ${n}장입니다.`,
    '[2학년]', `2학년은 🧵 실을 ${n}개 받습니다.`, `도장은 ${n}개입니다.`,
    '[전교생]', `상자는 ${n}개입니다.`,
  ];
  for (const layout of [' ', '\n', '\r\n']) {
    const source = [2, 3].map((n) => sections(n).join(layout));
    const expected = [...compareChangedSentences(...source, 1, 1).cards,
      ...compareChangedSentences(...source, 2, 1).cards,
      ...compareChangedSentences(...source, 6, 1).cards];
    const unique = [...new Map(expected.map((card) => [JSON.stringify(card), card])).values()];
    for (let grade = 1; grade <= 6; grade++) {
      const { defaultCards, otherGradeCards } = compare(...source, grade, 1);
      const all = [...defaultCards, ...otherGradeCards];
      assert.deepEqual(all.map(withoutTier).sort(byStart), unique.toSorted(byStart));
      for (const old of compareChangedSentences(...source, grade, 1).cards) {
        assert.ok(defaultCards.some((card) => JSON.stringify(withoutTier(card)) === JSON.stringify(old)));
      }
      for (const tier of [1, 2, 3]) {
        const slice = all.filter((card) => card.tier === tier);
        assert.deepEqual(slice, slice.toSorted(byStart));
      }
      for (const [i, side] of ['original', 'revised'].entries()) {
        for (const card of all) for (const row of card[side]) {
          assert.equal(source[i].slice(row.start, row.end), row.text);
          for (const mark of row.highlights) assert.equal(source[i].slice(mark.start, mark.end), mark.text);
        }
      }
      assert.ok(all.some(({ conditional }) => conditional));
      assert.ok(all.some(({ revised }) => revised.some(({ highlights }) => highlights.length)));
      if (grade === 2) assert.deepEqual(all.map(({ tier }) => tier), [1, 2, 2, 2, 3]);
    }
  }
});

function byStart(a, b) {
  return a.original[0].start - b.original[0].start;
}

test('one-sided changes remain cards while empty or unchanged editions produce none', () => {
  for (const [text, tier] of [['5학년은 우산을 가져옵니다.', 2], ['2학년은 우산을 가져옵니다.', 1]]) {
    for (const source of [['', text], [text, '']]) {
      const { defaultCards, otherGradeCards } = compare(...source, 2, 1);
      assert.deepEqual(otherGradeCards, []);
      assert.deepEqual(defaultCards.map((card) => card.tier), [tier]);
      assert.deepEqual(['original', 'revised'].map((side) => defaultCards[0][side].map((row) => row.text)),
        source.map((edition) => edition ? [edition] : []));
    }
  }
  for (const source of [['', '  '], ['5학년은 우산을 가져옵니다.', '5학년은 우산을 가져옵니다.']]) {
    assert.deepEqual(compare(...source, 2, 1), { defaultCards: [], otherGradeCards: [] });
  }
});

test('a closely aligned scope rewrite keeps both editions and takes the earlier tier', () => {
  const broad = '오전 9시에 집합합니다.';
  for (const [grade, tier] of [[2, 1], [5, 2]]) {
    const narrow = `${grade}학년은 오전 10시에 집합합니다.`;
    for (const [old, revised] of [[broad, narrow], [narrow, broad]]) {
      const source = [old, revised].map((row) => `🧵 준비를 마쳤습니다. ${row} 안내를 마칩니다.`);
      const { defaultCards, otherGradeCards } = compare(...source, 2, 1);
      assert.deepEqual(otherGradeCards, []);
      assert.deepEqual(defaultCards.map((card) => [card.tier, card.audienceUnspecified]), [[tier, true]]);
      assert.equal(defaultCards[0].bonus, undefined);
      for (const [index, side] of ['original', 'revised'].entries()) {
        assert.equal(defaultCards[0][side].length, 1);
        const { text, start, end } = defaultCards[0][side][0];
        assert.equal(text, [old, revised][index]);
        assert.equal(source[index].slice(start, end), text);
      }
    }
  }
});

test('each edition must independently establish other-grade scope in its evidence', () => {
  const sentence = (lead, hour) => `${lead}오전 ${hour}시에 모입니다.`;
  for (const [lead, tier] of [
    ['5학년은 ', 3],
    ['2학년은 ', 1],
    ['전교생은 ', 2],
    ['5학년은 전원 ', 2],
    ['5학년 학생은 ', 2],
    ['5학년 희망자는 ', 2],
    ['5학년은 친구와 ', 2],
    ['5학년은 표찰을 받고, 이번 주부터 정문은 ', 2],
    ['2학년은 표찰을 받고, 점검이 끝난 뒤 정문은 ', 2],
    ['■ 5학년 안내\n', 2],
  ]) {
    for (const source of [[sentence('5학년은 ', 8), sentence(lead, 9)],
      [sentence(lead, 8), sentence('5학년은 ', 9)]]) {
      const { defaultCards, otherGradeCards } = compare(...source, 2, 1);
      const cards = [...defaultCards, ...otherGradeCards];
      assert.ok(cards.length > 0, lead);
      assert.equal(otherGradeCards.length, tier === 3 ? 1 : 0, lead);
      assert.equal(cards[0].tier, tier, lead);
      for (const [index, side] of ['original', 'revised'].entries()) {
        const spans = cards.flatMap((card) => card[side]);
        assert.equal(spans.filter((row) => row.text.endsWith('모입니다.')).length, 1, lead);
        for (const { start, end, text } of spans) assert.equal(source[index].slice(start, end), text);
      }
    }
  }
});

test('an ambiguous scope rewrite keeps potential partners visible as separate cards', () => {
  for (const [source, spanCount] of [
    [['오전 9시에 집합합니다. 오전 8시에 집합합니다.', '5학년은 오전 10시에 집합합니다.'], 3],
    [['오전 9시에 집합합니다.', '5학년은 오전 10시에 모입니다.'], 2],
  ]) {
    for (const editions of [source, source.toReversed()]) {
      const { defaultCards, otherGradeCards } = compare(...editions, 2, 1);
      assert.deepEqual(otherGradeCards, []);
      assert.equal(defaultCards.length, 2);
      assert.ok(defaultCards.every(({ original, revised, tier }) => tier === 2 && (!original.length || !revised.length)));
      assert.equal(defaultCards.flatMap(({ original, revised }) => [...original, ...revised]).length, spanCount);
    }
  }
});

test('unrelated neighboring insertion and deletion retain separate one-sided cards', () => {
  const source = ['오전 9시에 집합합니다.', '5학년은 우산을 가져옵니다.'];
  for (const editions of [source, source.toReversed()]) {
    const { defaultCards, otherGradeCards } = compare(...editions, 2, 1);
    assert.deepEqual(defaultCards.map(({ tier }) => tier), [2, 2]);
    assert.deepEqual(otherGradeCards, []);
    for (const card of [...defaultCards, ...otherGradeCards]) {
      assert.equal(card.original.length + card.revised.length, 1);
    }
  }
});

test('historical cards remain in default and full disclosure is selection-independent across development', () => {
  for (const dataset of [readPhase3Development(), readPhase3Regressions()]) {
    for (const separator of [' ', '\n']) {
      const historical = evaluatePhase3(dataset, { separator });
      for (const [index, pair] of dataset.pairs.entries()) {
        const source = [pair.original.join(separator), pair.revised.join(separator)];
        let allGroups;
        for (const { grade, classNumber } of historical.pairs[index].selections) {
          const { defaultCards, otherGradeCards } = compare(...source, grade, classNumber);
          const disclosure = [...defaultCards, ...otherGradeCards];
          const groups = disclosure.map((card) => JSON.stringify(withoutTier(card))).sort();
          allGroups ??= groups;
          assert.deepEqual(groups, allGroups, pair.id);
          const ids = disclosure.flatMap(({ original, revised }) => [...original, ...revised].map(({ id }) => id));
          assert.equal(new Set(ids).size, ids.length, pair.id);
          const active = new Set(defaultCards.map((card) => JSON.stringify(withoutTier(card))));
          for (const card of compareChangedSentences(...source, grade, classNumber).cards) {
            assert.ok(active.has(JSON.stringify(card)), pair.id);
          }
        }
      }
    }
  }
});
