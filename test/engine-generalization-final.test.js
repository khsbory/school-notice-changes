import assert from 'node:assert/strict';
import test from 'node:test';
import { compareNotices } from '../src/engine.js';

const header = '[4학년]\r\n';
const span = (text) => ({ text, start: header.length, end: header.length + text.length });
const compare = (before, after, classNumber = 1) => compareNotices(header + before, header + after, 4, classNumber);
const cards = ({ confirmed }) => confirmed.map(({ field, severity, before, after }) => [field, severity, before, after]);

function assertReview(before, after) {
  for (const [original, revised] of [[before, after], [after, before]]) {
    const result = compare(original, revised);
    assert.equal(result.status, 'needs-review', revised);
    assert.deepEqual(cards(result), [], revised);
    assert.deepEqual(result.needsReview.map(({ evidence }) => evidence),
      [{ original: [span(original)], revised: [span(revised)] }]);
  }
}

for (const condition of ['늦게 오면', '늦게오면', '일찍 도착하면', '먼저가면', '늦게 닫으면', '빨리끝나면']) {
  test(`a bounded omitted-subject connective gates a labeled place (${condition})`, () => {
    assertReview(`장소: ${condition} 동쪽 현관`, `장소: ${condition} 서쪽 현관`);
  });
}

test('an omitted-subject condition still gates required and optional targets', () => {
  assertReview('필수 준비물: 삼각 자', '필수 준비물: 늦게오면 원형 자');
  assertReview('원하면 삼각 자를 가져와도 됩니다.', '원하면 먼저가면 원형 자를 가져와도 됩니다.');
});

for (const [before, after] of [
  ['두꺼운 도화지', '접은 종이'],
  ['작은 붓', '동봉한 작은 봉투'],
  ['굵은 끈', '재사용할 수 있는 천 주머니'],
  ['긴 자', '접은 얇은 철사'],
]) {
  test(`prenominal modifiers stay in the optional item (${after})`, () => {
    for (const classNumber of [1, 2]) {
      for (const [oldItem, newItem] of [[before, after], [after, before]]) {
        const original = `희망하면 ${oldItem}의 준비를 부탁드립니다.`;
        const revised = `희망하면 ${newItem}의 준비를 부탁드립니다.`;
        const result = compare(original, revised, classNumber);
        assert.equal(result.status, 'changed', revised);
        assert.deepEqual(result.needsReview, []);
        assert.deepEqual(cards(result), [['optional', 3, oldItem, newItem]]);
        assert.deepEqual(result.confirmed[0].evidence, { original: span(original), revised: span(revised) });
        assert.equal(compareNotices(header + original, header + revised, 5, classNumber).status, 'no-change');
      }
    }
  });
}

test('a genuine topic or a weather condition still defers an optional target', () => {
  const item = '희망하면 작은 종이를 가져와도 됩니다.';
  assertReview(item, '희망하면 담임은 접은 종이를 가져와도 됩니다.');
  assertReview(item, '희망하면 접은 종이는 담임에게 가져와도 됩니다.');
  assertReview(item, '희망하면 비가 오면 접은 종이를 가져와도 됩니다.');
  assertReview(item, '희망하면 접은 종이를 담임이 접은 천과 가져와도 됩니다.');
});

test('noun compounds and an absolute clock remain confirmable', () => {
  const check = (original, revised, expected) => {
    const result = compare(original, revised);
    assert.equal(result.status, 'changed', revised);
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(cards(result), [expected]);
  };
  check('선택 준비물: 수면 안대', '선택 준비물: 수면 귀마개', ['optional', 3, '수면 안대', '수면 귀마개']);
  check('장소: 수면 체험실', '장소: 수면 관찰실', ['place', 1, '수면 체험실', '수면 관찰실']);
  check('오전 9시부터 체험을 시작합니다.', '오전 10시부터 체험을 시작합니다.',
    ['time', 1, { hour: 9, minute: 0 }, { hour: 10, minute: 0 }]);
});
