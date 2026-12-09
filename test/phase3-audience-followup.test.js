import assert from 'node:assert/strict';
import test from 'node:test';
import { compareChangedSentences as compare } from '../src/changed-sentences.js';

const grades = [1, 2, 3, 4, 5, 6];
const layouts = [' ', '\n', '\r\n'];

function check(notices, grade, ...expected) {
  const { cards } = compare(...notices, grade, 1);
  assert.deepEqual(cards.map(({ original, revised }) => [
    original.map(({ text }) => text), revised.map(({ text }) => text),
  ]), expected.map(([before, after]) => [[before], [after]]), `grade ${grade}: ${notices[0]}`);
  for (const card of cards) {
    for (const [index, side] of ['original', 'revised'].entries()) {
      for (const { text, start, end } of card[side]) {
        assert.equal(notices[index].slice(start, end), text);
      }
    }
  }
}

const edit = (before, after) => [before, after];
const time = edit('집합은 9시입니다.', '집합은 10시입니다.');
const count = edit('봉투는 2장입니다.', '봉투는 3장입니다.');

test('compact and punctuated conjunctions preserve both editions for every named grade', () => {
  for (const join of ['놓고', '놓고 ', '놓습니다，', '놓습니다；', '놓으면서']) {
    const change = [2, 4].map((grade) => `1학년은 화분을 ${join}${grade}학년은 간판을 듭니다.`);
    for (const grade of grades) check(change, grade, ...([1, 2, 4].includes(grade) ? [change] : []));
  }
});

test('compact audience parsing consumes whole numbers and fails open on unclear joins', () => {
  const classes = [12, 14].map((room) => `1학년은 종이를 접고2학년 ${room}반은 색칠합니다.`);
  for (const grade of grades) {
    const expected = [1, 2].includes(grade) ? [classes] : [];
    const originalRoom = compare(...classes, grade, 12).cards.length;
    const revisedRoom = compare(...classes, grade, 14).cards.length;
    assert.equal(originalRoom, expected.length);
    assert.equal(revisedRoom, expected.length);
    check(classes, grade, ...(grade === 1 ? [classes] : []));
  }
  for (const prefix of ['접고1', '접습니다', '접고１']) {
    const change = [2, 4].map((grade) => `1학년은 종이를 ${prefix}${grade}학년은 색칠합니다.`);
    for (const grade of grades) check(change, grade, change);
  }
});

test('a first marked notice title carries new declarations and all-school resets forward', () => {
  const override = edit('4학년은 준비합니다.', '4학년은 미리 준비합니다.');
  for (const separator of layouts) for (const title of [
    '[6학년 합창 발표 안내]', '【6학년 합창 발표 안내】', '◆ 6학년 합창 발표 안내',
    '◆ 6학년 합창 발표 안내입니다.',
  ]) {
    const exact = time.map((sentence) => [title, override[0], sentence].join(separator));
    for (const grade of grades) check(exact, grade, ...(grade === 4 ? [time] : []));
    for (const reset of ['전교는', '전 학년은']) {
      const notices = time.map((sentence, side) =>
        [title, override[side], sentence, `${reset} 이동합니다.`, count[side]].join(separator));
      for (const grade of grades) check(notices, grade, ...(grade === 4 ? [override, time, count] : [count]));
    }
  }
});

test('a later section ends the opener while parallel marked sections retain sentence-only overrides', () => {
  const override = edit('4학년은 지도를 받습니다.', '4학년은 안내장을 받습니다.');
  for (const separator of layouts) for (const [title, heading, document] of [
    ['[6학년 합창 발표 안내]', '[2학년 3반]', true],
    ['■ 6학년 합창 발표 안내', '2. 2학년 준비물 안내', true],
    ['[6학년 합창 발표 안내]', '[2학년 판화 실습 안내]', false],
    ['■ 6학년 합창 발표 안내', '■ 2학년 판화 실습 안내', false],
    ['1. 6학년 합창 발표 안내', '2. 2학년 판화 실습 안내', false],
    ['■ 6학년 안내', '※ 공통 안내', false],
  ]) {
    const notices = time.map((sentence, side) =>
      [title, override[side], sentence, heading, count[side]].join(separator));
    for (const grade of grades) {
      const local = grade === 4 ? [override] : [];
      const inherited = grade === (document ? 4 : 6) ? [time] : [];
      const next = heading.includes('공통') || (grade === 2 && !heading.includes('3반')) ? [count] : [];
      check(notices, grade, ...local, ...inherited, ...next);
    }
  }
});

test('uncertain audience declarations keep the following body visible until scope is established again', () => {
  for (const separator of layouts) for (const interruption of [
    '일부 학생은 먼저 준비합니다.', '해당 학급만 먼저 이동합니다.', '대상: 희망자입니다.',
    '7학년은 먼저 이동합니다.', '4학년과 해당 학급은 먼저 이동합니다.',
    '짐을 정리하고, 일부 학생은 먼저 이동합니다.', '한편, 다른 학생들은 먼저 이동합니다.',
  ]) {
    const make = (side) => ['6학년 합창 발표 안내입니다.', count[side], interruption, time[side],
      '3학년은 복도로 나갑니다.', edit('안내판은 2개입니다.', '안내판은 3개입니다.')[side]].join(separator);
    const last = edit('안내판은 2개입니다.', '안내판은 3개입니다.');
    const exact = time.map((sentence) => ['6학년 합창 발표 안내입니다.', interruption, sentence].join(separator));
    for (const grade of grades) {
      check(exact, grade, time);
      check([make(0), make(1)], grade, ...(grade === 6 ? [count, time] : grade === 3 ? [time, last] : [time]));
    }
  }
});

test('only neutral locations and modifiers leave the document default in force', () => {
  for (const separator of layouts) for (const sentence of [
    '해당 교실에서 연습합니다.', '다른 도구를 가져옵니다.',
    '한편, 같은 곡을 연습합니다.', '한편, 합창 발표는 내일 시작합니다.',
  ]) {
    const notices = time.map((change) => ['6학년 합창 발표 안내입니다.', sentence, change].join(separator));
    for (const grade of grades) check(notices, grade, ...(grade === 6 ? [time] : []));
  }
  for (const separator of layouts) for (const sentence of [
    '일부 학생에게 지도를 전합니다.', '4학년 교실에서 연습합니다.', '정리하는 동안 다른 학생의 작품을 봅니다.',
  ]) {
    const notices = time.map((change) => ['6학년 합창 발표 안내입니다.', sentence, change].join(separator));
    for (const grade of grades) check(notices, grade, time);
  }
});

test('a signaled switch to a new topic drops the old document default', () => {
  for (const transition of [
    '한편, 도서 교환 행사는 다음 주에 시작합니다.',
    '도서 교환 행사 안내입니다.',
  ]) {
    const notices = time.map((change) => ['6학년 합창 발표 안내입니다.', transition, change].join(' '));
    for (const grade of grades) check(notices, grade, time);
  }
});

test('a later credible audience survives earlier incidental mentions in the same sentence', () => {
  const notices = time.map((change) => [
    '6학년 합창 발표 안내입니다.',
    '5학년 교실 앞에 짐을 놓고 3학년 교실로 간 뒤, 일부 학생은 먼저 이동합니다.',
    change,
  ].join(' '));
  for (const grade of grades) check(notices, grade, time);
});

test('a proven audience after a transition re-establishes the document default', () => {
  for (const separator of layouts) for (const [declaration, audience] of [
    ['한편, 4학년은 체육관으로 갑니다.', [4]],
    ['반면에 전 학년은 체육관으로 갑니다.', grades],
  ]) {
    const notices = time.map((change) =>
      ['6학년 합창 발표 안내입니다.', '일부 학생은 먼저 이동합니다.', declaration, change].join(separator));
    for (const grade of grades) check(notices, grade, ...(audience.includes(grade) ? [time] : []));
  }
});
