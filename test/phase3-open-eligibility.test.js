import assert from 'node:assert/strict';
import test from 'node:test';
import { compareChangedSentences as compare } from '../src/changed-sentences.js';

const grades = [1, 2, 3, 4, 5, 6];
const layouts = [' ', '\n', '\r\n'];
const title = '2학년 화분 체험 안내입니다.';
const deadline = ['신청은 3시까지입니다.', '신청은 4시까지입니다.'];
const meeting = ['집합은 9시입니다.', '집합은 10시입니다.'];

function check(layout, parts, expectedForGrade) {
  const notices = [0, 1].map((side) =>
    parts.map((part) => Array.isArray(part) ? part[side] : part).join(layout));
  for (const grade of grades) {
    const { cards } = compare(...notices, grade, 1);
    assert.deepEqual(cards.map(({ original, revised }) => [
      original.map(({ text }) => text), revised.map(({ text }) => text),
    ]), expectedForGrade(grade).map(([before, after]) => [[before], [after]]),
    `grade ${grade}: ${JSON.stringify(notices[0])}`);
    for (const card of cards) {
      for (const [index, side] of ['original', 'revised'].entries()) {
        for (const { start, end, text } of card[side]) {
          assert.equal(notices[index].slice(start, end), text);
        }
      }
    }
  }
}

test('explicit open eligibility overrides an adjacent event reference with inherited scope', () => {
  for (const layout of layouts) for (const [event, eligibility] of [
    ['화분 체험', '누구나 3시까지 신청할 수 있습니다.'],
    ['인형극', '학년과 관계없이 3시까지 참가할 수 있습니다.'],
    ['종이 공작', '누구든지 3시까지 참여 가능합니다.'],
  ]) {
    const change = [3, 4].map((hour) =>
      `이 ${event.split(' ').at(-1)}은 ${eligibility.replace('3시', `${hour}시`)}`);
    check(layout, [`2학년은 ${event}을 합니다.`, change], () => [change]);
  }
});

test('an unqualified eligibility statement suspends the title scope for connected registration', () => {
  for (const layout of layouts) {
    check(layout, [title, '누구나 참여할 수 있습니다.', deadline], () => [deadline]);
  }
});

test('a fixed audience resumes filtering after a grade-independent statement', () => {
  for (const layout of layouts) {
    check(layout, [
      title, '학년에 상관없이 참여가 가능합니다.', deadline, '4학년은 강당으로 이동합니다.', meeting,
    ], (grade) => grade === 4 ? [deadline, meeting] : [deadline]);
  }
});

test('event-specific eligibility stays visible before a new explicitly scoped section', () => {
  for (const layout of layouts) {
    const opening = ['이 체험은 누구라도 신청할 수 있습니다.', '이 체험은 누구라도 현장에서 신청할 수 있습니다.'];
    check(layout, [title, opening, deadline[0], '[4학년]', meeting], (grade) => grade === 4 ? [opening, meeting] : [opening]);
    check(layout, [title, opening[0], deadline, '[4학년]', meeting], (grade) => grade === 4 ? [deadline, meeting] : [deadline]);
  }
});

test('incidental, quoted, negative and conditional universals interrupt the title scope', () => {
  for (const layout of layouts) for (const sentence of [
    '누구나 쉽게 읽을 수 있습니다.',
    '누구나 사용하는 이름을 적습니다.',
    '담당자는 누구나 참여할 수 있다고 말합니다.',
    '안내판에 “누구나 참여할 수 있습니다.”라고 쓰지 않습니다.',
    '예시를 읽습니다. “다음 문장을 읽으세요. 누구나 참여할 수 있습니다.”라고 적혀 있습니다.',
    '누구나 참여할 수 있는 것은 아닙니다.',
    '누구나 참여할 수 없습니다.',
    '준비물을 가져오면 누구나 참여할 수 있습니다.',
    '누구나 참여할 수 있으면 접수를 시작합니다.',
  ]) {
    check(layout, [title, sentence, deadline], () => [deadline]);
  }
});
