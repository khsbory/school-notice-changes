import assert from 'node:assert/strict';
import test from 'node:test';
import { compareNotices } from '../src/engine.js';

const heading = '공작 안내 📎\r\n[4학년 2반]\r\n';
const span = (text) => ({ text, start: heading.length, end: heading.length + text.length });
const compare = (before, after) => compareNotices(heading + before, heading + after, 4, 2);

function assertReview(before, after) {
  for (const [original, revised] of [[before, after], [after, before]]) {
    const result = compare(original, revised);
    assert.equal(result.status, 'needs-review', revised);
    assert.deepEqual(result.confirmed, [], revised);
    assert.deepEqual(result.needsReview.map(({ evidence }) => evidence),
      [{ original: [span(original)], revised: [span(revised)] }]);
  }
}

function assertChange(original, revised, field, severity, before, after) {
  const result = compare(original, revised);
  assert.equal(result.status, 'changed', revised);
  assert.deepEqual(result.needsReview, []);
  assert.deepEqual(result.confirmed.map((card) => [card.field, card.severity, card.before, card.after]),
    [[field, severity, before, after]]);
  assert.deepEqual(result.confirmed[0].evidence, { original: span(original), revised: span(revised) });
}

test('the reported honorific lateness condition requires review', () => {
  assertReview('장소: 늦게 오시면 북관 복도.', '장소: 늦게 오시면 남관 복도.');
});

for (const condition of ['늦게오시면', '늦게 도착하시면', '먼저받으시면', '늦게 오면', '늦게오면', '먼저 받으면']) {
  test(`an adverbial condition retains its raw place evidence (${condition})`, () => {
    assertReview(`  장소: ${condition}  후문 쉼터.`, `\t장소: ${condition}  정문 쉼터.`);
  });
}

test('an honorific condition attached to an optional preparation request requires review', () => {
  const item = '선택 준비물: 짧은 빨대.';
  assertReview(item, '  선택 준비물: 희망하면 늦게오시면 묶은 리본을 가져와도 됩니다.');
  assertReview(item, '\t희망하면 늦게 도착하시면 묶은 리본을 가져와도 됩니다.');
});

test('a topic in a labeled optional request requires review', () => {
  assertReview('선택 준비물: 얇은 철사.', '선택 준비물: 희망하면 보호자는 묶은 리본을 가져와도 됩니다.');
});

test('a marked target in a labeled optional preparation request requires review', () => {
  assertReview('선택 준비물: 짧은 빨대.', '선택 준비물: 원하시면 지도자에게 접은 천의 준비를 부탁드립니다.');
});

test('the optional label supplies the choice for a request without a choice prefix', () => {
  const item = '선택 준비물: 굵은 끈.';
  assertReview(item, '선택 준비물: 접은 천은 지도자에게 가져와도 좋습니다.');
  assertChange(item, '선택 준비물: 접은 천을 가져와도 좋습니다.', 'optional', 3, '굵은 끈', '접은 천');
});

test('a topic in an unlabeled optional request also requires review', () => {
  assertReview('희망하면 작은 구슬을 가져와도 됩니다.', '희망하면 지도자는 묶은 리본을 가져와도 됩니다.');
});

test('a labeled request with a single item and no topic confirms', () => {
  assertChange('  선택 준비물: 얇은 철사.', '\t선택 준비물: 희망하면 묶은 리본을 가져와도 됩니다.',
    'optional', 3, '얇은 철사', '묶은 리본');
});

test('unlabeled requests with single items and no topics confirm', () => {
  assertChange('희망하시면 굵은 끈을 가져와도 됩니다.', '원하시면 접은 천의 준비를 부탁드립니다.',
    'optional', 3, '굵은 끈', '접은 천');
});

test('ordinary noun rows still confirm with the original text and offsets', () => {
  assertChange('  선택 준비물: 가면, 작은 붓.', '\t선택 준비물: 가면, 짧은 빨대.',
    'optional', 3, '작은 붓', '짧은 빨대');
  assertChange('장소: 면회 안내실.', '장소: 수면 체험실.', 'place', 1, '면회 안내실', '수면 체험실');
  assertChange('선택 준비물: 접이식 우산.', '선택 준비물: 작은 단추.',
    'optional', 3, '접이식 우산', '작은 단추');
});
