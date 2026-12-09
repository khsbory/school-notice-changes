import assert from 'node:assert/strict';
import test from 'node:test';
import { compareNotices } from '../src/engine.js';

const heading = '시설 안내 📍\r\n[3학년]\r\n';
const span = (text) => ({ start: heading.length, end: heading.length + text.length, text });
const compare = (before, after) => compareNotices(heading + before, heading + after, 3, 2);
const directions = (before, after) => [[before, after], [after, before]];

for (const [delimiter, before, after] of [
  ['parentheses', '장소: 본관(1층)만 사용.', '장소: 별관(2층)만 사용.'],
  ['square brackets', '  3학년은 장소: [신청자] 만 입장.', '\t3학년은 장소: [수료생] 만 입장.'],
  ['Korean quotes', '  장소: 「본관(1층)」만 사용.', '\t장소: 「별관(2층)」만 사용.'],
  ['curly quotes', '  장소: “오전”만은 본관 사용.', '\t장소: “오후”만은 별관 사용.'],
  ['numeric annotation', '장소: 본관(1)만 사용.', '장소: 별관(2)만 사용.'],
]) {
  for (const [index, [original, revised]] of directions(before, after).entries()) {
    test(`restrictive 만 after ${delimiter} requires review (${index === 0 ? 'forward' : 'reverse'})`, () => {
      const result = compare(original, revised);
      assert.equal(result.status, 'needs-review');
      assert.deepEqual(result.confirmed, []);
      assert.deepEqual(result.needsReview.map(({ evidence }) => [evidence.original.at(-1), evidence.revised.at(-1)]),
        [[span(original), span(revised)]]);
    });
  }
}

test('ordinary parenthesized place changes confirm with exact evidence', () => {
  for (const [before, after] of directions('본관(1층)', '별관(2층)')) {
    const original = `  장소: ${before}.`;
    const revised = `\t장소: ${after}.`;
    const result = compare(original, revised);
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(result.confirmed.map(({ field, severity, before, after, evidence }) =>
      ({ field, severity, before, after, evidence })), [
      { field: 'place', severity: 1, before, after, evidence: { original: span(original), revised: span(revised) } },
    ]);
  }
});
