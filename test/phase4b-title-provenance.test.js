import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareReadingOrder } from '../src/changed-sentences.js';

function results(source, grade, room = 1) {
  const { defaultCards, otherGradeCards } = compareReadingOrder(...source, grade, room);
  return [...defaultCards, ...otherGradeCards].map(({ original, revised, tier, audienceUnspecified }, i) => {
    const evidence = [original, revised].map((rows, edition) => rows.map(({ start, end, text }) => {
      assert.equal(source[edition].slice(start, end), text);
      return text;
    }));
    assert.equal(i < defaultCards.length, tier < 3);
    return { evidence, tier, audienceUnspecified };
  });
}

const instructions = ['오전 8시에 모입니다.', '오전 9시에 모입니다.'];
const pair = (rows, tier, audienceUnspecified = tier === 2) =>
  ({ evidence: rows.map((row) => [row]), tier, audienceUnspecified });

test('confirmed numeric headings and opening titles scope each edition in both layouts', () => {
  for (const heading of ['[2학년 1반]', '■ 2학년 1반 판화 안내', '1. 2학년 1반 판화 안내',
    '2학년 1반 판화 체험을 안내합니다.']) {
    for (const separator of [' ', '\n']) {
      const source = instructions.map((row) => heading + separator + row);
      for (const rows of [instructions, instructions.toReversed()]) {
        const editions = rows === instructions ? source : source.toReversed();
        assert.deepEqual(results(editions, 2), [pair(rows, 1)], heading);
        assert.deepEqual(results(editions, 5), [pair(rows, 3)], heading);
        assert.deepEqual(results(editions, 2, 2), [pair(rows, 2, false)], heading);
      }
    }
  }
});

test('a cohort title stops at competing recipients, new headings and independent clauses', () => {
  for (const join of [' ', '\n']) {
    const rows = (n) => [
      `모둠마다 판을 ${n}장씩 나눕니다.`,
      '준비를 끝냅니다.',
      `보호자는 표찰을 ${n}장 받습니다.`,
      '상자를 닫습니다.',
      `붓은 ${n}개입니다.`,
      '[5학년]',
      `전교생은 실을 ${n}개 받습니다.`,
      '문을 닫습니다.',
      `펜은 ${n}개입니다.`,
      '[5학년]',
      `모두 판을 ${n}장 받습니다.`,
      '창문을 닫습니다.',
      `통은 ${n}개입니다.`,
      '[5학년]',
      `판을 놓고 정문은 ${n}시에 엽니다.`,
      '[일정 안내]',
      `오전 ${n}시에 정리합니다.`,
    ];
    const source = [2, 3].map((n) => ['[5학년]', ...rows(n)].join(join));
    for (const editions of [source, source.toReversed()]) {
      for (const grade of [2, 5]) {
        const cards = results(editions, grade);
        const revised = rows(editions === source ? 3 : 2);
        assert.equal(cards.length, 9);
        for (const [index, tier] of [[0, grade === 5 ? 1 : 3], [2, 2], [4, 2], [6, 2], [8, 2],
          [10, 2], [12, 2], [14, 2], [16, 2]]) {
          assert.equal(cards.find(({ evidence }) => evidence[1].includes(revised[index]))?.tier, tier, revised[index]);
        }
        assert.equal(cards.find(({ evidence }) => evidence[1].includes(revised[6])).audienceUnspecified, false);
      }
    }
  }
});

test('a title and a direct declaration each contribute their own edition’s priority', () => {
  for (const join of [' ', '\n']) {
    for (const [declaration, tier] of [['5학년은 ', 3], ['2학년은 ', 1], ['전교생은 ', 2], ['5학년 학생은 ', 2]]) {
      const rows = [declaration + instructions[0], instructions[1]];
      for (const evidence of [rows, rows.toReversed()]) {
        const source = evidence.map((row) => '[5학년]' + join + row);
        assert.deepEqual(results(source, 2), [pair(evidence, tier, false)]);
      }
    }
  }
});

test('a new document topic clears title provenance and uncertain titles stay open', () => {
  for (const join of [' ', '\n']) {
    for (const lead of [
      ['5학년 판화 체험을 안내합니다.', '한편, 합창 공연은 별관에서 합니다.'],
      ['■ 5학년 또는 희망자 판화 안내'],
    ]) {
      const source = instructions.map((row) => [...lead, row].join(join));
      assert.deepEqual(results(source, 2), [pair(instructions, 2)]);
    }
  }
});

test('title-based priority comes from either edition but an absent side stays open', () => {
  const source = ['[5학년]', '[2학년]'].map((heading, i) => heading + '\n' + instructions[i]);
  for (const editions of [source, source.toReversed()]) {
    const first = results(editions, 2);
    assert.equal(first[0].tier, 1);
    assert.equal(first.length, 1);
    assert.ok(first[0].evidence.every((rows) => rows.length === 2));
  }
  for (const editions of [['[5학년]\n', '[5학년]\n' + instructions[0]], ['[5학년]\n' + instructions[0], '[5학년]\n']]) {
    assert.deepEqual(results(editions, 2).map(({ tier }) => tier), [2]);
  }
});
