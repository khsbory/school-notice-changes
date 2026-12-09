import assert from 'node:assert/strict';
import test from 'node:test';
import { compareChangedSentences } from '../src/changed-sentences.js';

function shown(before, after, grade, classNumber = 1) {
  return compareChangedSentences(before, after, grade, classNumber).cards
    .flatMap(({ original, revised }) => [...original, ...revised].map(({ text }) => text));
}

function notices(prefix) {
  return [`${prefix}강당에 모입니다.`, `${prefix}도서관에 모입니다.`];
}

for (const [prefix, grades, classes] of [
  ['2학년이 ', [2], [1, 2, 3, 4]],
  ['2~4학년이 ', [2, 3, 4], [1, 2, 3, 4]],
  ['2학년과 4학년이 ', [2, 4], [1, 2, 3, 4]],
  ['2학년 1반 및 3반이 ', [2], [1, 3]],
  ['2학년 2반 학생들이 ', [2], [2]],
  ['2학년에 한해 ', [2], [1, 2, 3, 4]],
  ['2~4학년 2반에 한해서는 ', [2, 3, 4], [2]],
  ['2학년과 4학년에한하여 ', [2, 4], [1, 2, 3, 4]],
  ['2학년 1반 및 3반에 한하여, ', [2], [1, 3]],
  ['2학년 2반 학생에 한해 ', [2], [2]],
]) {
  test(`audience prefix ${prefix.trim()} filters each grade and class`, () => {
    const rows = notices(prefix);
    for (let grade = 1; grade <= 6; grade++) {
      for (let room = 1; room <= 4; room++) {
        assert.deepEqual(shown(...rows, grade, room),
          grades.includes(grade) && classes.includes(room) ? rows : [], `grade ${grade}, class ${room}`);
      }
    }
  });
}

test('cohort location phrases interrupt the heading across locative and bare forms', () => {
  for (const [before, after] of [
    ['2학년 교실 앞에서 모입니다.', '2학년 복도 앞에서 모입니다.'],
    ['2학년 교실에 모입니다.', '2학년 복도에 모입니다.'],
    ['2학년 교실에서는 걷습니다.', '2학년 복도에서는 기다립니다.'],
    ['2학년 교실 앞 집합.', '2학년 복도 앞 집합.'],
    ['2학년 교실/복도 앞.', '2학년 교실/복도 뒤.'],
  ]) {
    assert.deepEqual(shown(before, after, 6), [before, after]);
    assert.deepEqual(shown(`[5학년] ${before}`, `[5학년] ${after}`, 5), [before, after]);
    assert.deepEqual(shown(`[5학년] ${before}`, `[5학년] ${after}`, 2), [before, after]);
  }
});

test('prefix boundaries and uncertain audiences keep changed evidence visible', () => {
  for (const prefix of [
    '안내문에서 2학년이 도울 때 ',
    '접수는 2학년에 한해 진행하고 ',
    '2학년이나 보호자가 ',
    '2학년이 아닌 학생은 ',
    '4~2학년이 ',
    '2학년과 일부 학생에 한해서 ',
    '대상: 2학년 또는 해당 반에 한해 ',
  ]) {
    const rows = notices(prefix);
    assert.deepEqual(shown(...rows, 6), rows, prefix);
  }
  const instruction = notices('');
  for (const separator of [' ', '\n']) {
    const prefix = `[5학년]${separator}대상: 일부 학생${separator}`;
    const rows = instruction.map((row) => prefix + row);
    assert.equal(shown(...rows, 2).length, 2);
    assert.ok(shown(...rows, 2).every((row, index) => row.endsWith(instruction[index])));
  }
});

test('subject and limiter scope changes retain both editions for either audience', () => {
  for (const [before, after] of [
    ['2학년이 강당에 모입니다.', '4학년이 강당에 모입니다.'],
    ['2학년에 한해 강당에 모입니다.', '4학년에 한하여 도서관에 모입니다.'],
    ['2학년 1반이 강당에 모입니다.', '2학년 3반에 한해 강당에 모입니다.'],
  ]) {
    const old = `같은 안내입니다. ${before} 6학년은 강당에서 연습합니다.`;
    const next = `같은 안내입니다. ${after} 6학년은 도서관에서 연습합니다.`;
    assert.deepEqual(shown(old, next, 2), [before, after]);
    if (after.startsWith('4학년')) assert.deepEqual(shown(old, next, 4), [before, after]);
    else assert.deepEqual(shown(old, next, 2, 3), [before, after]);
    assert.deepEqual(shown(old, next, 5), []);
  }
});
