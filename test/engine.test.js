import assert from 'node:assert/strict';
import test from 'node:test';
import { compareNotices } from '../src/engine.js';

test('identical notices have no changes and changed prose requires review', () => {
  const original = '화분을 관찰합니다.';
  assert.equal(compareNotices(original, original, 4, 3).status, 'no-change');
  const revised = '복도에서 이야기합니다.';
  const result = compareNotices(original, revised, 4, 3);
  assert.equal(result.status, 'needs-review');
  assert.deepEqual(result.needsReview[0].evidence, {
    original: [{ start: 0, end: original.length, text: original }],
    revised: [{ start: 0, end: revised.length, text: revised }],
  });
});

test('validates input and bounds comparison work before parsing', () => {
  for (const args of [
    [' ', '공지', 1, 1], ['공지', 8, 1, 1], ['공지', '공지', 7, 1],
    ['공지', '공지', 1, 0], ['가'.repeat(24001), '공지', 1, 1],
    ['안내. '.repeat(401), '공지', 1, 1],
  ]) {
    assert.equal(compareNotices(...args).status, 'cannot-compare');
  }
});

test('segments sentences while preserving decimals, markers and raw offsets', () => {
  const original = '1. 간격 1.5미터.\r\n  🎻소리를 들어요.';
  const revised = '1. 간격 1.5미터.\n  🎻소리를 녹음해요.';
  const result = compareNotices(original, revised, 2, 2);
  assert.equal(result.status, 'needs-review');
  for (const [side, input] of Object.entries({ original, revised })) {
    const [span] = result.needsReview[0].evidence[side];
    assert.equal(span.start, input.indexOf('🎻'));
    assert.equal(span.end, input.length);
    assert.equal(input.slice(span.start, span.end), span.text);
  }
});

test('compares explicit locations only within their grade and class', () => {
  const original = '4학년 7반: 집합 장소: 서고';
  const revised = '4학년 7반: 집합 장소: 음악실';
  const result = compareNotices(original, revised, 4, 7);
  assert.equal(result.status, 'changed');
  assert.deepEqual(result.confirmed.map(({ field, severity, before, after }) =>
    [field, severity, before, after]), [['place', 1, '서고', '음악실']]);
  assert.equal(compareNotices(original, revised, 4, 8).status, 'no-change');
  assert.equal(compareNotices('장소: 서고', '집합 장소: 음악실', 4, 7).status, 'needs-review');
  assert.equal(compareNotices('4학년은 서고에 모입니다.', '4학년은 음악실에 모입니다.', 4, 7).status, 'needs-review');
});

test('scope ambiguity survives apparent exclusion and closed lists can change participation', () => {
  assert.equal(compareNotices('2학년은 집합 장소: 서고', '2학년 제외 집합 장소: 서고', 4, 1).status, 'needs-review');
  assert.equal(compareNotices('7반은 집합 장소: 서고', '7반은 집합 장소: 안내실', 4, 1).status, 'needs-review');
  assert.equal(compareNotices('2학년은 집합 장소: 서고', '3학년은 집합 장소: 서고', 2, 1).status, 'needs-review');
  const original = '참여 대상: 2·5학년';
  const revised = '참여 대상: 5학년, 6학년 9반';
  const result = compareNotices(original, revised, 6, 9);
  assert.deepEqual(result.confirmed.map(({ field, before, after }) =>
    [field, before, after]), [['audience', false, true]]);
  assert.equal(compareNotices(original, revised, 6, 8).status, 'no-change');
  assert.equal(compareNotices(original, '참여 대상: 5학년 등', 2, 1).status, 'needs-review');
});

test('scope headers apply until a blank line and changed headers retain downstream evidence', () => {
  const original = '[4학년 7반]\n장소: 서고\n\n장소: 상담실';
  const revised = '[4학년 7반]\n장소: 음악실\n\n장소: 진로실';
  const result = compareNotices(original, revised, 2, 1);
  assert.deepEqual(result.confirmed.map(({ after }) => after), ['진로실']);
  const changed = compareNotices(original, original.replace('4학년', '2학년'), 2, 7);
  assert.equal(changed.status, 'needs-review');
  assert.ok(changed.needsReview.some(({ evidence }) =>
    evidence.original.some(({ text }) => text === '장소: 서고')));
});

test('duplicates and reordered rows keep their raw evidence without forced matches', () => {
  const original = '장소: 서고\n장소: 서고\n안내가 끝났습니다.';
  const revised = '장소: 음악실\n장소: 서고\n안내가 끝났습니다.';
  const result = compareNotices(original, revised, 2, 1);
  assert.equal(result.status, 'needs-review');
  assert.equal(result.confirmed.length, 0);
  assert.deepEqual(result.needsReview[0].evidence.original.map(({ start }) => start), [0, 7]);
  assert.equal(compareNotices('장소: 서고\n집합 장소: 광장', '집합 장소: 광장\n장소: 서고', 2, 1).status, 'needs-review');
});

test('a shared schedule span yields separate typed cards in deterministic order', () => {
  const original = '일정: 2040-02-29 오전 11시 12분';
  const revised = '일정: 2041-03-01 14:08';
  const result = compareNotices(original, revised, 3, 1);
  assert.deepEqual(result.confirmed.map(({ field, before, after }) => [field, before, after]), [
    ['date', { year: 2040, month: 2, day: 29 }, { year: 2041, month: 3, day: 1 }],
    ['time', { hour: 11, minute: 12 }, { hour: 14, minute: 8 }],
  ]);
  assert.equal(result.confirmed[1].display.after, '오후 2시 8분');
  assert.deepEqual(result.confirmed[0].evidence, result.confirmed[1].evidence);
  assert.equal(compareNotices('시간: 오전 12시', '시간: 00:00', 3, 1).status, 'no-change');
});

test('invalid, relative, and different-precision dates or times are unknown', () => {
  for (const [original, revised] of [
    ['날짜: 2041-02-29', '날짜: 2041-03-01'],
    ['날짜: 3월 21일', '날짜: 2041-03-21'],
    ['날짜: 3월 21일', '날짜: 내일'],
    ['시간: 23:20', '시간: 24:00'],
    ['시간: 17:30', '시간: 점심 직후'],
    ['시간: 17:30', '시간: 17:30경'],
    ['출발 시간: 17:30', '시간: 18:30'],
  ]) assert.equal(compareNotices(original, revised, 3, 1).status, 'needs-review', revised);
});

test('clear requirements survive a different ambiguous field, with true absence represented by null', () => {
  const original = '3학년 4반은 도서실에서 만납니다.\n3학년은 실습에 쓸 고무줄을 준비하세요.\n안내 끝.';
  const revised = '3학년 4반은 식당에서 만납니다.\n3학년은 실습에 쓸 골판지를 준비하세요.\n3학년 선택 준비물: 천 조각\n안내 끝.';
  const result = compareNotices(original, revised, 3, 4);
  assert.equal(result.status, 'needs-review');
  assert.equal(result.needsReview.length, 1);
  assert.deepEqual(result.confirmed.map(({ field, before, after }) => [field, before, after]), [
    ['required', '고무줄', '골판지'], ['optional', null, '천 조각'],
  ]);
  assert.equal(result.confirmed[1].evidence.original, null);
  const deletion = compareNotices(revised, original, 3, 4);
  assert.equal(deletion.confirmed[1].evidence.revised, null);
  const unknown = compareNotices('선택 준비물: 미정', '선택 준비물: 손전등', 3, 4);
  assert.equal(unknown.status, 'needs-review');
  assert.equal(unknown.confirmed.length, 0);
});

test('clear item lists retain common items and do not invent multiple replacements', () => {
  const result = compareNotices('필수 준비물: 비누, 수건', '필수 준비물: 비누, 집게, 천', 3, 2);
  assert.deepEqual(result.confirmed.map(({ before, after }) => [before, after]), [
    [null, '집게'], [null, '천'], ['수건', null],
  ]);
  assert.equal(compareNotices('준비물: 비누 또는 수건', '준비물: 천', 3, 2).status, 'needs-review');
  const mixed = compareNotices('일정: 7월 8일 13:25', '일정: 7월 9일 점심 직후', 3, 2);
  assert.equal(mixed.status, 'needs-review');
  assert.deepEqual(mixed.confirmed.map(({ field }) => field), ['date']);
});

test('wording is confirmed only for recognized equivalent expressions and typed semantics', () => {
  const result = compareNotices('5학년은 참여할 수 있어요.', '5학년은 참여 가능합니다.', 5, 1);
  assert.equal(result.status, 'no-change');
  assert.deepEqual(result.confirmed.map(({ field, severity }) => [field, severity]), [['wording', 4]]);
  assert.equal(compareNotices('5학년은 여기서 만나 주세요.', '5학년은 여기서 기다려 주세요.', 5, 1).status, 'needs-review');
  assert.equal(compareNotices('5학년은 참여한다고 들었어요.', '5학년은 참여가 어려워요.', 5, 1).status, 'needs-review');
});

test('scope exceptions and schedule alternatives cannot be mistaken for known values', () => {
  assert.equal(compareNotices('2학년 외에는 준비물: 도시락', '2학년 외에는 준비물: 물통', 6, 1).status, 'needs-review');
  const alternatives = compareNotices('일정: 8월 7일 또는 8월 9일', '일정: 8월 8일 또는 8월 9일', 3, 1);
  assert.equal(alternatives.status, 'needs-review');
  assert.equal(alternatives.confirmed.length, 0);
  const mixedScope = compareNotices('참여 대상: 전교 및 2학년', '참여 대상: 6학년', 6, 1);
  assert.equal(mixedScope.status, 'needs-review');
  assert.equal(compareNotices('가'.repeat(1201), '공지', 1, 1).status, 'cannot-compare');
});

test('possible requirement moves across an unchanged anchor are not additions and deletions', () => {
  const original = '필수 준비물: 자석\n친구의 작품을 관찰합니다.';
  const revised = '친구의 작품을 관찰합니다.\n필수 준비물: 면봉';
  const result = compareNotices(original, revised, 3, 1);
  assert.equal(result.status, 'needs-review');
  assert.equal(result.confirmed.length, 0);
});

test('unchanged closed lists cannot make an unrelated downstream change disappear', () => {
  const original = '참여 대상: 1학년\n2학년 집합 장소: 전시실';
  const revised = '참여 대상: 1학년\n2학년 집합 장소: 야외 무대';
  const result = compareNotices(original, revised, 2, 1);
  assert.equal(result.status, 'changed');
  assert.equal(result.confirmed[0].after, '야외 무대');
});

test('a rule candidate crossing shared duplicate evidence stays unresolved', () => {
  const original = '필수 준비물: 박스\n질문을 적어 주세요.\n질문을 적어 주세요.';
  const revised = '질문을 적어 주세요.\n질문을 적어 주세요.\n필수 준비물: 분필';
  const result = compareNotices(original, revised, 3, 1);
  assert.equal(result.status, 'needs-review');
  assert.equal(result.confirmed.length, 0);
  assert.deepEqual(result.needsReview[0].evidence.original.map(({ text }) => text), original.split('\n'));
  assert.deepEqual(result.needsReview[0].evidence.revised.map(({ text }) => text), revised.split('\n'));
});

test('conflicting statement and heading scopes require review for any selection', () => {
  const original = '[2학년]\n4학년 집합 장소: 도서관';
  const revised = '[2학년]\n4학년 집합 장소: 과학실';
  const result = compareNotices(original, revised, 6, 1);
  assert.equal(result.status, 'needs-review');
  assert.equal(result.confirmed.length, 0);
  const narrow = compareNotices(
    '[4학년]\n4학년 7반 집합 장소: 도서관',
    '[4학년]\n4학년 7반 집합 장소: 과학실', 4, 7,
  );
  assert.equal(narrow.confirmed[0].after, '과학실');
});
