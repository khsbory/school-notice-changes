import assert from 'node:assert/strict';
import test from 'node:test';
import { compareChangedSentences as compare } from '../src/changed-sentences.js';

const layouts = [' ', '\n', '\r\n'];
const grades = [1, 2, 3, 4, 5, 6];
const title = '2학년 목공 실습 안내입니다.';
const section = '[2학년 2반]';
const hours = [7, 8];
const time = hours.map((hour) => `집합은 ${hour}시입니다.`);
const plan = '재료는 미리 놓습니다.';

function check(layout, parts, expected) {
  const notices = hours.map((_, side) => parts.map((part) => Array.isArray(part) ? part[side] : part).join(layout));
  for (const grade of grades) for (const room of [1, 2]) {
    const { cards } = compare(...notices, grade, room);
    for (const [index, side] of ['original', 'revised'].entries()) {
      const rows = cards.flatMap((card) => card[side]);
      assert.deepEqual(rows.map(({ text }) => text), expected(grade, room).map((edit) => edit[index]),
        `grade ${grade}, class ${room}: ${JSON.stringify(notices[index])}`);
      for (const { text, start, end, highlights } of rows) {
        const offset = notices[index].indexOf(text);
        assert.equal(start, offset);
        assert.equal(end, offset + text.length);
        for (const span of highlights) assert.equal(notices[index].slice(span.start, span.end), span.text);
      }
    }
  }
}

test('body audience wording at the start, middle and end suspends both title and section scope', () => {
  for (const layout of layouts) for (const heading of [title, section]) for (const sentence of [
    (hour) => `보호자분들께서는 ${hour}시에 모입니다.`,
    (hour) => `안내장을 학부모대표에게 ${hour}시에 건넵니다.`,
    (hour) => `${hour}시에 기다리는 사람은 신청자들입니다.`,
    (hour) => `해당 실습은 희망자에 한해 ${hour}시에 시작합니다.`,
    (hour) => `재료를 ${hour}시에 각 가정에 보냅니다.`,
    (hour) => `안내문을 ${hour}시에 동아리원에게 전합니다.`,
    (hour) => `교실 앞에서 4학년 학생을 ${hour}시에 만납니다.`,
    (hour) => `정리는 ${hour}시까지입니다, 참가자도 함께합니다.`,
    (hour) => `안내는 ${hour}시에 발송하며 전체에 공지합니다.`,
    (hour) => `${hour}시에 누구든 사용할 수 있습니다.`,
    (hour) => `오시는 분들께 ${hour}시에 안내장을 드립니다.`,
    (hour) => `${hour}시에 ８반과 만납니다.`,
  ]) {
    const change = hours.map(sentence);
    check(layout, [heading, change, plan], () => [change]);
    check(layout, [heading, change[0], time], () => [time]);
  }
});

test('a paragraph interruption clears the outer title even after a blank line', () => {
  for (const layout of layouts.slice(1)) {
    const declaration = '3학년: 재료는 미리 놓습니다.';
    const cue = '안내문을 학부모에게 보냅니다.';
    check(layout, [title, declaration, time], (grade) => grade === 3 ? [time] : []);
    check(layout, [title, declaration, cue + layout, time], () => [time]);
  }
});

test('an adjacent event reference borrows scope only for neutral wording', () => {
  for (const layout of layouts) {
    const event = '2학년은 목공 실습을 합니다.';
    const neutral = hours.map((hour) => `해당 실습은 ${hour}시에 시작합니다.`);
    check(layout, [event, neutral], (grade) => grade === 2 ? [neutral] : []);
    for (const cue of ['모든 가정에', '희망자에게', '학생대표들과', '4반과']) {
      const change = hours.map((hour) => `해당 실습은 ${hour}시에 ${cue} 함께합니다.`);
      check(layout, [event, change], () => [change]);
      check(layout, [event, change[0], neutral], () => [neutral]);
    }
  }
});

test('neutral event language keeps structural scope and a new independent scope can follow an interruption', () => {
  const end = hours.map((hour) => `정리는 ${hour}시까지입니다.`);
  for (const layout of layouts) {
    for (const [heading, selected] of [[title, (g) => g === 2], [section, (g, r) => g === 2 && r === 2]]) {
      check(layout, [heading, '해당 실습은 강당에서 진행합니다.', time], (g, r) => selected(g, r) ? [time] : []);
      check(layout, [heading, '2반은 먼저 나갑니다.', time, '[5학년 2반]', plan, end],
        (g, r) => g === 5 && r === 2 ? [time, end] : [time]);
      check(layout, [heading, '안내문을 참가자에게 보냅니다.', '4학년은 강당으로 갑니다.', time],
        (grade) => grade === 4 ? [time] : []);
    }
  }
});

test('direct grade and class filtering and direct clause unions survive without borrowed scope', () => {
  for (const layout of layouts) {
    const direct = hours.map((hour) => `4학년 2반 학생들은 ${hour}시에 모입니다.`);
    const union = hours.map((hour) => `4학년 2반은 ${hour}시에 모이고, 5학년은 복도에 섭니다.`);
    const uncertain = hours.map((hour) => `4학년은 ${hour}시에 보호자분들과 모입니다.`);
    check(layout, [section, direct], (g, r) => g === 4 && r === 2 ? [direct] : []);
    check(layout, [section, union], (g, r) => (g === 4 && r === 2) || g === 5 ? [union] : []);
    check(layout, [section, uncertain], () => [uncertain]);
    check(layout, [section, uncertain[0], time], () => [time]);
  }
});
