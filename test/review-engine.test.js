import assert from 'node:assert/strict';
import test from 'node:test';
import { compareNotices } from '../src/engine.js';

const span = (text, start = 0) => ({ start, end: start + text.length, text });

test('review 1: visible headings close grade scope without a blank line', () => {
  const prefix = '[2학년]\n시간: 10:00\n';
  for (const heading of ['공통 안내:', '[안전 안내]', '이동 안내：']) {
    const original = prefix + heading + '\n집합 장소: 서고';
    const revised = original.replace('서고', '음악실');
    const result = compareNotices(original, revised, 4, 1);
    assert.equal(result.status, 'needs-review', heading);
    assert.deepEqual(result.needsReview[0].evidence.original.map(({ text }) => text),
      [heading, '집합 장소: 서고']);
  }
  const original = prefix + '집합 장소: 서고';
  const revised = original.replace('서고', '음악실');
  assert.equal(compareNotices(original, revised, 4, 1).status, 'no-change');
  assert.equal(compareNotices(original, revised, 2, 1).confirmed[0].after, '음악실');
  const explicit = '[2학년]\n시간: 10:00\n4학년 2반 :\n집합 장소: 서고';
  const changed = explicit.replace('서고', '음악실');
  assert.equal(compareNotices(explicit, changed, 4, 2).confirmed[0].after, '음악실');
  assert.equal(compareNotices(explicit, changed, 4, 1).status, 'no-change');
});

test('review 1: a heading-only insertion retains affected downstream evidence', () => {
  const original = '[2학년]\n집합 장소: 서고';
  const revised = '[2학년]\n공통 안내:\n집합 장소: 서고';
  const result = compareNotices(original, revised, 4, 1);
  assert.equal(result.status, 'needs-review');
  assert.ok(result.needsReview.some(({ evidence }) =>
    evidence.original.some(({ text }) => text === '집합 장소: 서고') &&
    evidence.revised.some(({ text }) => text === '집합 장소: 서고')));
});

for (const [field, original, revised, grade, clearField] of [
  ['audience', '우천 시에는 2학년만 참여합니다.', '우천 시에는 3학년만 참여합니다.', 2, 'place'],
  ['place', '집합 장소: 맑으면 서고', '집합 장소: 음악실', 4, 'time'],
  ['required', '비가 오면 우산을 꼭 가져오세요.', '비가 오면 우비를 꼭 가져오세요.', 4, 'place'],
]) {
  test(`review 2: conditional ${field} stays unresolved while a clear ${clearField} changes`, () => {
    const clear = clearField === 'place'
      ? ['장소: 상담실', '장소: 진로실'] : ['시간: 10:00', '시간: 11:00'];
    const result = compareNotices(original + '\n' + clear[0], revised + '\n' + clear[1], grade, 1);
    assert.equal(result.status, 'needs-review');
    assert.deepEqual(result.confirmed.map((card) => card.field), [clearField]);
    assert.deepEqual(result.needsReview[0].evidence, { original: [span(original)], revised: [span(revised)] });
    if (field === 'required') {
      const clearItems = compareNotices('가면을 꼭 가져오세요.', '라면을 꼭 가져오세요.', grade, 1);
      assert.deepEqual(clearItems.confirmed.map(({ before, after }) => [before, after]), [['가면', '라면']]);
    }
  });
}

for (const [field, original, revised, before, after] of [
  ['audience', '2학년만 참여합니다.', '3학년만 참여합니다.', true, false],
  ['place', '서고', '음악실', '서고', '음악실'],
  ['required', '접시를 꼭 가져오세요.', '수저를 꼭 가져오세요.', '접시', '수저'],
]) {
  const notice = (text, condition = '') => {
    const body = condition ? condition + ' ' + text : text;
    return field === 'place' ? '집합 장소: ' + body : body;
  };

  for (const condition of ['우천시에는', '우천 시에는', '우천시엔', '우천 시엔', '우천시', '비가오면', '행사 취소시에는']) {
    test(`conditional marker: ${condition} keeps ${field} under review`, () => {
      const left = notice(original, condition);
      const right = notice(revised, condition);
      const result = compareNotices(left + '\n시간: 10:00', right + '\n시간: 11:00', 2, 1);
      assert.deepEqual(result.confirmed.map(({ field, before, after }) => [field, before, after]), [
        ['time', { hour: 10, minute: 0 }, { hour: 11, minute: 0 }],
      ]);
      assert.equal(result.status, 'needs-review');
      assert.deepEqual(result.needsReview.map(({ evidence }) => evidence), [
        { original: [span(left)], revised: [span(right)] },
      ]);
    });
  }

  if (field === 'audience') {
    // The restrictive particle alone is sufficient to defer a changed audience sentence.
    test('conditional marker: a plain restrictive audience requires review', () => {
      const result = compareNotices(notice(original), notice(revised), 2, 1);
      assert.equal(result.status, 'needs-review');
      assert.deepEqual(result.confirmed, []);
      assert.deepEqual(result.needsReview.map(({ evidence }) => evidence), [
        { original: [span(original)], revised: [span(revised)] },
      ]);
    });
    continue;
  }

  test(`conditional marker: unconditional ${field} still confirms`, () => {
    const result = compareNotices(notice(original), notice(revised), 2, 1);
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.confirmed.map((card) => [card.field, card.before, card.after]), [[field, before, after]]);
    assert.deepEqual(result.needsReview, []);
  });
}

test('review 3: class-scoped place preserves both raw spans on each side', () => {
  const heading = '  [4학년 2반]  ';
  const before = '  집합 장소: 서고  ';
  const after = '\t집합 장소: 음악실 ';
  const prefix = '안내가 끝났습니다.\r\n';
  const original = prefix + heading + '\r\n' + before;
  const revised = prefix + heading + '\r\n' + after;
  const result = compareNotices(original, revised, 4, 2);
  assert.equal(result.status, 'changed');
  assert.equal(result.confirmed[0].after, '음악실');
  const valueStart = prefix.length + heading.length + 2;
  assert.deepEqual(result.confirmed[0].evidence, { original: span(before, valueStart), revised: span(after, valueStart) });
  assert.deepEqual(result.confirmed[0].supportingEvidence, {
    original: span(heading, prefix.length), revised: span(heading, prefix.length),
  });
  assert.equal(compareNotices(original, revised, 4, 1).status, 'no-change');
});

test('review 4: dotted dates are intact while ordinary sentences still split', () => {
  const prefix = '안내입니다. ';
  const before = '일정: 2040. 5. 9.';
  const after = '일정: 2041. 5. 9.';
  const result = compareNotices(prefix + before + ' 시간: 10:00.', prefix + after + ' 시간: 11:00.', 4, 1);
  assert.equal(result.status, 'needs-review');
  assert.deepEqual(result.needsReview.map(({ evidence }) => evidence), [
    { original: [span(before, prefix.length)], revised: [span(after, prefix.length)] },
  ]);
  assert.deepEqual(result.confirmed.map(({ field, evidence }) => [field, evidence]), [
    ['time', { original: span('시간: 10:00.', prefix.length + before.length + 1),
      revised: span('시간: 11:00.', prefix.length + after.length + 1) }],
  ]);
});
