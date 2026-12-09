import assert from 'node:assert/strict';
import test from 'node:test';
import { compareNotices } from '../src/engine.js';

const prefix = '안내 🧭\r\n';
const compare = (left, right) => compareNotices(left, right, 4, 1);
const span = (input, text) => {
  const start = input.indexOf(text);
  assert.ok(start >= 0, text);
  return { start, end: start + text.length, text };
};

function assertIsolatedReview(left, right, clearLeft, clearRight, field) {
  for (const [before, after, clearBefore, clearAfter] of [
    [left, right, clearLeft, clearRight], [right, left, clearRight, clearLeft],
  ]) {
    const original = `${prefix}${before} ${clearBefore}\r\n`;
    const revised = `${prefix}${after} ${clearAfter}\r\n`;
    const result = compare(original, revised);
    assert.equal(result.status, 'needs-review', `${before} → ${after}`);
    assert.deepEqual(result.needsReview.map(({ evidence }) => evidence), [{
      original: [span(original, before)], revised: [span(revised, after)],
    }]);
    assert.deepEqual(result.confirmed.map(({ field, evidence }) => [field, evidence]), [[field, {
      original: span(original, clearBefore), revised: span(revised, clearAfter),
    }]]);
  }
}

for (const [ending, modifiers] of [
  ['-(으)면', ['서두르면 ', '도장을찍으면', '모이면 ', '모이면', '오면', '줄을 서 면 ']],
  ['-(으)시면', ['머무르시면 ', '접으시면', '누우 시면 ']],
  ['-는 경우', ['조퇴하는 경우 ', '미끄러지는경우에는', '인계받으시는 경우엔 ']],
  ['-일 때', ['보호실이 대기실일 때 ', '상담일때에는', '당직이실 때 ']],
  ['-될 때', ['배정될 때 ', '소집될때만', '반납하실 때 ']],
  ['-시에는', ['정전 시에는 ', '교체시에는', '분실 시엔 ', '대피시 ']],
  ['-에 한해', ['수료반에 한해 ', '동반객에한하여', '외부팀에 한해서는 ']],
  ['-만', ['당번만 ', '동반팀 만 ', '선발조만은 ', '수료반만이 ', '수료생만', '팀만']],
]) {
  for (const modifier of modifiers) {
    test(`${ending} defers changed places with verbatim evidence (${modifier.trim()})`, () => {
      assertIsolatedReview(`  장소: ${modifier}석조실.`, `\t장소: ${modifier}전시실.`,
        '날짜: 8월 19일.', '날짜: 8월 20일.', 'date');
    });
  }
}

test('unrecognized eligibility and plain restrictive audiences defer in either direction', () => {
  for (const [left, right] of [
    ['참여 대상: 장비를 갖추시면 4학년.', '참여 대상: 장비를 갖추시면 5학년.'],
    ['참여 대상: 교대조에 한해 4학년.', '참여 대상: 교대조에 한해 5학년.'],
    ['4학년만 참여합니다.', '5학년만 참여합니다.'],
    ['4학년 만 참여합니다.', '5학년 만 참여합니다.'],
  ]) {
    assertIsolatedReview(`  ${left}`, `\t${right}`, '장소: 매표소.', '장소: 자료실.', 'place');
  }
});

test('conditional date and clock rows defer while the other schedule field can change', () => {
  assertIsolatedReview('  날짜: 점검하는 경우 8월 19일.', '\t날짜: 점검하는 경우 8월 20일.',
    '시간: 14:21.', '시간: 15:22.', 'time');
  assertIsolatedReview('  시간: 동행팀에한해 14:21.', '\t시간: 동행팀에한해 15:22.',
    '날짜: 8월 19일.', '날짜: 8월 20일.', 'date');
});

test('an optional preparation cue cannot absorb a topic or a second gate', () => {
  for (const modifier of ['보호자는 ', '누우시면 ']) {
    assertIsolatedReview(`  선택 준비물: 원하시면 ${modifier}철제 집게를 가져와도 됩니다.`,
      `\t선택 준비물: 원하시면 ${modifier}나무 집게를 가져와도 됩니다.`,
      '장소: 매표소.', '장소: 자료실.', 'place');
  }
  assertIsolatedReview('  선택 준비물: 보호자는 철제 집게.', '\t선택 준비물: 보호자는 나무 집게.',
    '장소: 매표소.', '장소: 자료실.', 'place');
});

test('absolute fields, lexical homographs and scoped preparation remain confirmable', () => {
  for (const [left, right, fields] of [
    ['참여 대상: 4학년.', '참여 대상: 5학년.', ['audience']],
    ['장소: 수면 연구실.', '장소: 만화 전시실.', ['place']],
    ['장소: 정문 만남 광장.', '장소: 3만 석 공연장.', ['place']],
    ['장소: 10만명 광장.', '장소: 만석 광장.', ['place']],
    ['장소: 불만 상담실.', '장소: 삼만 석 공연장.', ['place']],
    ['날짜: 8월 19일.', '날짜: 8월 20일.', ['date']],
    ['오후 2시에 시작합니다.', '오후 3시에 시작합니다.', ['time']],
    ['2028-08-19에 출발합니다.', '2028-08-20에 출발합니다.', ['date']],
    ['원하시면 철제 집게를 가져와도 됩니다.', '원하시면 나무 집게를 가져와도 됩니다.', ['optional']],
    ['고정할 때 쓸 집게를 준비하세요.', '고정할 때 쓸 받침대를 준비하세요.', ['required']],
  ]) {
    for (const [before, after] of [[left, right], [right, left]]) {
      const result = compare(prefix + before, prefix + after);
      assert.equal(result.status, 'changed', after);
      assert.deepEqual(result.needsReview, []);
      assert.deepEqual(result.confirmed.map(({ field, evidence }) => [field, evidence]), fields.map((field) => [field, {
        original: span(prefix + before, before), revised: span(prefix + after, after),
      }]));
    }
  }
});

test('an unchanged gated row does not affect separate unconditional rows', () => {
  const original = `${prefix}장소: 연기되면 뒤뜰.\r\n시간: 09:00.`;
  const revised = original.replace('09:00', '오전 9시');
  assert.deepEqual(compare(original, revised), { status: 'no-change', confirmed: [], needsReview: [] });
});
