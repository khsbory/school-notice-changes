import assert from 'node:assert/strict';
import test from 'node:test';
import { compareNotices } from '../src/engine.js';

const header = '종이 공작 안내 📎\r\n[5학년 3반]\r\n';
const start = { text: '[5학년 3반]', start: header.indexOf('['), end: header.length - 2 };
const compare = (original, revised, classNumber = 3) => compareNotices(original, revised, 5, classNumber);
const cards = ({ confirmed }) => confirmed.map(({ field, severity, before, after }) => [field, severity, before, after]);
const span = (text) => text === null ? null : { text, start: header.length, end: header.length + text.length };

function assertOptional(original, revised, before, after) {
  const end = '안내 끝';
  const notice = (line) => header + (line === null ? '' : `${line}\r\n`) + end;
  for (const [left, right, oldItem, newItem] of [[original, revised, before, after], [revised, original, after, before]]) {
    const result = compare(notice(left), notice(right));
    assert.equal(result.status, 'changed', `${left} → ${right}`);
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(cards(result), [['optional', 3, oldItem, newItem]]);
    assert.deepEqual(result.confirmed[0].evidence, { original: span(left), revised: span(right) });
    assert.deepEqual(result.confirmed[0].supportingEvidence, {
      original: left === null ? null : start, revised: right === null ? null : start,
    });
    assert.equal(compare(notice(left), notice(right), 2).status, 'no-change');
  }
}

test('choice-scoped preparation can be added, deleted, or replaced', () => {
  assertOptional(null, '  희망하면 압화 카드를 준비해 주세요.', null, '압화 카드');
  assertOptional('원하시면 밀랍 종이를 가져오셔도 돼요.', '희망하면 삼베 천을 준비해도 됩니다.', '밀랍 종이', '삼베 천');
  assertOptional('원하면 가면을 가져와도 됩니다.', '희망하시면 작은 솔의 준비도 부탁드려요.', '가면', '작은 솔');
});

test('availability can scope the item itself, including a noun-purpose modifier', () => {
  assertOptional(null, '황동 자가 있으면 지참해도 좋습니다.', null, '황동 자');
  assertOptional('찍을 때 쓸 나무 도장이 있으면 가져오세요.', '찍을 때 쓸 스펀지 붓은 있으면 가져와도 돼요.', '나무 도장', '스펀지 붓');
  assertOptional('준비물: 나침반이 있으면', '렌즈가 있으면 렌즈를 가져와도 됩니다.', '나침반', '렌즈');
});

test('selection annotations and explicit labels compose with an item row', () => {
  assertOptional('준비물: 자수틀 (선택)', '선택 준비물: 원하면 면실', '자수틀', '면실');
  assertOptional('준비물: 책갈피(있으면)', '준비물: 유리펜(희망하면)', '책갈피', '유리펜');
});

test('required and optional status changes keep evidence from both rows', () => {
  const required = '필수 준비물: 자개 단추';
  const optional = '원하면 자개 단추를 준비하세요.';
  for (const [left, right, expected] of [
    [required, optional, [['required', 2, '자개 단추', null], ['optional', 3, null, '자개 단추']]],
    [optional, required, [['required', 2, null, '자개 단추'], ['optional', 3, '자개 단추', null]]],
  ]) {
    const result = compare(header + left, header + right);
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(cards(result), expected);
    for (const card of result.confirmed) {
      assert.deepEqual(card.evidence, { original: span(left), revised: span(right) });
      assert.deepEqual(card.supportingEvidence, { original: start, revised: start });
    }
  }
});

test('an opposite eligibility or participation row does not become an item change', () => {
  const item = '원하면 은박지를 준비해도 됩니다.';
  for (const ambiguous of [
    '희망자만 참여합니다.', '원하면 2층에서 참여할 수 있어요.',
    '확인서가 있으면 환불해 드려요.', '준비물: 희망하면 참가비를 환불해 드립니다.',
    '원하면 은박지를 가져와도 되지만 등록자만 참여합니다.',
    '보호자 동의가 있으면 은박지를 가져와도 됩니다.',
    '준비물: 면봉, 은박지(선택)',
  ]) {
    for (const [left, right] of [[item, ambiguous], [ambiguous, item]]) {
      const result = compare(header + left, header + right);
      assert.equal(result.status, 'needs-review', right);
      assert.deepEqual(cards(result), []);
      assert.deepEqual(result.needsReview.map(({ evidence }) => evidence), [{ original: [span(left)], revised: [span(right)] }]);
    }
  }
});

test('optional markers do not mask a same-row gate, and unrelated changes survive', () => {
  const item = '있으면 아크릴 판을 가져와도 돼요.';
  for (const gated of [
    '서리가 내리면 원하면 구리판을 가져와도 돼요.',
    '희망하면, 비 오면 구리판을 가져와도 됩니다.',
    '원하면 오후 2시 이후 구리판을 가져와도 됩니다.',
    '원하면 보호자 동의 후 구리판을 가져와도 됩니다.',
    '행사가 취소되면 구리판(선택)을 준비하세요.',
    '선택 준비물: 우박이 오면 구리판',
  ]) {
    const original = `${header}${item}\r\n날짜: 6월 11일\r\n필수 준비물: 종이 끈`;
    const revised = `${header}${gated}\r\n날짜: 6월 13일\r\n필수 준비물: 헝겊 끈`;
    const result = compare(original, revised);
    assert.equal(result.status, 'needs-review', gated);
    assert.deepEqual(cards(result), [
      ['date', 1, { year: null, month: 6, day: 11 }, { year: null, month: 6, day: 13 }],
      ['required', 2, '종이 끈', '헝겊 끈'],
    ]);
    assert.deepEqual(result.needsReview.map(({ evidence }) => evidence), [{ original: [span(item)], revised: [span(gated)] }]);
  }
});
