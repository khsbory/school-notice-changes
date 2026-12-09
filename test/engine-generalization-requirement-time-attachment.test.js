import assert from 'node:assert/strict';
import test from 'node:test';
import { compareNotices } from '../src/engine.js';

const prefix = '안내 📌\r\n';
const span = (text) => ({ start: prefix.length, end: prefix.length + text.length, text });
const compare = (before, after) => compareNotices(prefix + before + '\r\n', prefix + after + '\r\n', 3, 2);

test('a time expression attached to the use of an item permits a required item swap', () => {
  for (const [before, after, removed, added] of [
    ['3학년은 조립할 때 쓸 집게를 준비하세요.', '3학년은 조립할 때 쓸 작은 받침대를 준비하세요.', '집게', '작은 받침대'],
    ['그림을 그릴  때 사용할 연필을 꼭 가져오세요.', '그림을 그릴 때 사용할 색연필을 꼭 가져오세요.', '연필', '색연필'],
    ['칠할때 활용할 붓을 준비하세요.', '칠할때 활용할 작은 솔을 준비하세요.', '붓', '작은 솔'],
  ]) {
    for (const [original, revised, oldItem, newItem] of [[before, after, removed, added], [after, before, added, removed]]) {
      const result = compare(original, revised);
      assert.equal(result.status, 'changed', original);
      assert.deepEqual(result.needsReview, []);
      assert.deepEqual(result.confirmed.map(({ field, severity, before, after, evidence }) =>
        ({ field, severity, before, after, evidence })), [{
        field: 'required', severity: 2, before: oldItem, after: newItem,
        evidence: { original: span(original), revised: span(revised) },
      }]);
    }
  }
});

function assertReview(original, revised) {
  for (const [before, after] of [[original, revised], [revised, original]]) {
    const result = compare(before, after);
    assert.equal(result.status, 'needs-review', before);
    assert.deepEqual(result.confirmed, [], before);
    assert.deepEqual(result.needsReview.map(({ evidence }) => evidence),
      [{ original: [span(before)], revised: [span(after)] }], before);
  }
}

test('conditions on preparing or bringing an item retain exact review evidence', () => {
  for (const condition of [
    '조립할 때는', '조립할때만', '조립할 때',
    '작업이 끝날 때 조립할 때 쓸', '행사 전 조립할 때 쓸',
    '오전 10시부터 오후 1시까지 조립할 때 쓸',
    '우천시에는조립할 때 쓸', '비가 내릴  때 조립할 때 쓸',
    '신청자만 조립할 때 쓸', '도구가 있으면 조립할 때 쓸',
  ]) {
    assertReview(`  ${condition} 집게를 꼭 가져오세요.`, `  ${condition} 작은 받침대를 꼭 가져오세요.`);
  }
});

test('the noun-purpose modifier also works with an optional preparation action', () => {
  for (const [original, revised] of [
    ['원하면 조립할 때 쓸 집게를 꼭 가져오세요.', '원하면 조립할 때 쓸 받침대를 꼭 가져오세요.'],
    ['원하면 조립할 때 쓸 집게를 가져와도 됩니다.', '원하면 조립할 때 쓸 받침대를 가져와도 됩니다.'],
    ['조립할 때 쓸 집게가 있으면 가져와도 됩니다.', '조립할 때 쓸 받침대가 있으면 가져와도 됩니다.'],
  ]) {
    const result = compare(original, revised);
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(result.confirmed.map(({ field, severity, before, after, evidence }) => ({ field, severity, before, after, evidence })),
      [{ field: 'optional', severity: 3, before: '집게', after: '받침대', evidence: { original: span(original), revised: span(revised) } }]);
  }
});

test('schedule ranges retain review while absolute schedule labels confirm', () => {
  assertReview('  시간: 오전 9시부터 오후 1시까지.', '  시간: 오전 10시부터 오후 2시까지.');
  const original = '일정: 12월 14일 오전 9시.';
  const revised = '일정: 12월 15일 오전 10시.';
  const result = compare(original, revised);
  assert.equal(result.status, 'changed');
  assert.deepEqual(result.needsReview, []);
  assert.deepEqual(result.confirmed.map(({ field, severity, evidence }) => [field, severity, evidence]), [
    ['date', 1, { original: span(original), revised: span(revised) }],
    ['time', 1, { original: span(original), revised: span(revised) }],
  ]);
});
