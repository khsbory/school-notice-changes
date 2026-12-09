import assert from 'node:assert/strict';
import test from 'node:test';
import { compareNotices } from '../src/engine.js';

const compare = (original, revised) => compareNotices(original, revised, 3, 2);

function assertReview(original, revised) {
  for (const [before, after] of [[original, revised], [revised, original]]) {
    const result = compare(before, after);
    assert.equal(result.status, 'needs-review', `${before} → ${after}`);
    assert.deepEqual(result.confirmed, [], `${before} → ${after}`);
    for (const [side, input] of [['original', before], ['revised', after]]) {
      const spans = result.needsReview.flatMap(({ evidence }) => evidence[side]);
      assert.ok(spans.length > 0);
      for (const span of spans) assert.equal(input.slice(span.start, span.end), span.text);
    }
  }
}

test('participation predicates compose nominal particles and polite endings', () => {
  for (const [before, after] of [
    ['참여가 가능합니다', '참여할 수도 있어요'],
    ['참여는 가능해요', '참여할 수가 있습니다'],
    ['참여도 가능하지요', '참여할 수  있지요'],
  ]) {
    const original = `3학년 2반: ${before}.`;
    const revised = `3학년 2반: ${after}.`;
    const result = compare(original, revised);
    assert.equal(result.status, 'no-change');
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(result.confirmed.map(({ field, severity, before, after }) => [field, severity, before, after]),
      [['wording', 4, before, after.replace(/\s+/gu, ' ')]]);
    assert.equal(result.confirmed[0].evidence.revised.text, revised);
  }
});

test('preparation requests compose verb nominalizers, particles, and polite endings', () => {
  for (const [before, after, expectedBefore, expectedAfter] of [
    ['색종이를 준비하시기를 바라요', '털실  준비도 부탁드려요', '색종이', '털실'],
    ['접착제 준비를 부탁해요', '가위를 준비하기를 바랍니다', '접착제', '가위'],
    ['나무젓가락을 준비해 주시기 바랍니다', '고무줄의 준비를 부탁합니다', '나무젓가락', '고무줄'],
  ]) {
    const result = compare(`${before}.`, `${after}.`);
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(result.confirmed.map(({ field, severity, before, after }) => [field, severity, before, after]),
      [['required', 2, expectedBefore, expectedAfter]]);
  }
  const wording = compare('털실을 준비하시기 바라요.', '털실 준비도 부탁드려요.');
  assert.deepEqual(wording.confirmed.map(({ field, before, after }) => [field, before, after]),
    [['wording', '바라요', '부탁드려요']]);
});

test('negation, qualifications, ambiguous targets, and unsupported predicates require review', () => {
  for (const revised of [
    '참여할 수는 없어요.', '참여가 불가능합니다.', '참여가 가능하지 않아요.',
    '참여가 가능할 수도 있어요.', '참여는 아직 가능해요.', '참여만 가능해요.',
    '참여가 가능한가요?', 'Participation is permitted.', '参加できます。',
  ]) assertReview('참여가 가능합니다.', revised);

  for (const revised of [
    '고무줄을 준비하지 않기를 바랍니다.', '고무줄을 준비하지 않아도 됩니다.',
    '고무줄을 준비하기 바라지 않아요.', '굳이 고무줄을 준비하기 바랍니다.',
    '되도록 고무줄 준비를 부탁드립니다.', '고무줄이나 털실 준비를 부탁드려요.',
    '학생에게 고무줄 준비를 부탁드립니다.', '고무줄만 준비를 부탁드립니다.',
    '학교에서 쓸 고무줄 준비를 부탁드립니다.', 'Please bring an elastic band.',
    '가능한 한 고무줄을 준비하세요.', '고무줄은 학부모가 준비를 부탁드려요.',
  ]) assertReview('털실 준비도 부탁드려요.', revised);
});

test('conditional place changes require review with original UTF-16 evidence', () => {
  const original = '도토리 안내 📌\r\n  장소: 소리뜰.\r\n';
  for (const value of [
    '우천시에는과학실', '비가 내릴 때 과학실', '강풍 시엔 옹기방', '서리가 끼면 돌담방',
    '한파가 닥칠경우에는 온돌방', '햇볕이 강할때에는 그늘쉼터', '물이 불어나는 동안 나무홀',
    '바람이 잦아들면온실', '안개가 낀 날에는 조각방', '비가 그치면',
    '신청자만 종이공방', '2026-12-12 이후 바느질방',
  ]) {
    const raw = `  장소: ${value}.`;
    const revised = `도토리 안내 📌\r\n${raw}\r\n`;
    assertReview(original, revised);
    const result = compare(original, revised);
    const start = revised.indexOf(raw);
    assert.deepEqual(result.needsReview[0].evidence.revised, [{ start, end: start + raw.length, text: raw }]);
  }
});

test('ordinary place names and preparation nouns do not become conditions', () => {
  const place = compare('장소: 서쪽 현관.', '장소: 정면 현관.');
  assert.deepEqual(place.confirmed.map(({ field, after }) => [field, after]), [['place', '정면 현관']]);
  const items = compare('필수 준비물: 가면, 풀.', '필수 준비물: 라면, 풀.');
  assert.deepEqual(items.confirmed.map(({ field, before, after }) => [field, before, after]), [['required', '가면', '라면']]);
});

for (const [label, item, replacement, field] of [
  ['준비물', '수면  안대', '귀마개', 'required'],
  ['필수 준비물', '도면 파일', '종이 봉투', 'required'],
  ['필수 준비물', '가면 세트', '색종이', 'required'],
  ['선택 준비물', '라면 용기', '종이 그릇', 'optional'],
  ['선택 준비물', '화면보호필름', '손거울', 'optional'],
  ['준비물', '인쇄면 보호지', '포장지', 'required'],
]) {
  test(`lexical -면 boundary confirms ${label}: ${item}`, () => {
    const prefix = '안내 📌\r\n';
    const before = `${label}: ${item}`;
    const after = `${label}: ${replacement}`;
    const result = compare(prefix + before, prefix + after);
    const span = (text) => ({ start: prefix.length, end: prefix.length + text.length, text });
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(result.confirmed.map(({ field, before, after, evidence }) => ({ field, before, after, evidence })),
      [{ field, before: item.replace(/\s+/gu, ' '), after: replacement, evidence: { original: span(before), revised: span(after) } }]);
  });
}

for (const [label, ordinary, conditional] of [
  ['장소', '소리뜰', '우천시에는과학실'],
  ['장소', '소리뜰', '비가 내릴 때 과학실'],
  ['장소', '소리뜰', '문이 열리면 복도'],
  ['준비물', '실내화', '행사가 끝나면귀마개'],
  ['선택 준비물', '손거울', '신청하면 손전등'],
]) {
  test(`lexical -면 boundary retains review for ${conditional}`, () => {
    const prefix = '안내 📌\r\n';
    const original = `${prefix}  ${label}: ${ordinary}.\r\n`;
    const raw = `  ${label}: ${conditional}.`;
    const revised = `${prefix}${raw}\r\n`;
    assertReview(original, revised);
    assert.deepEqual(compare(original, revised).needsReview.flatMap(({ evidence }) => evidence.revised),
      [{ start: prefix.length, end: prefix.length + raw.length, text: raw }]);
  });
}

test('conditions gate audience, schedule, and both types of preparation', () => {
  for (const [original, revised] of [
    ['3학년만 참여합니다.', '기온이 낮을 때에는 4학년만 참여합니다.'],
    ['참여 대상: 3학년.', '참여 대상: 동의한 경우 4학년.'],
    ['장소: 물결방.', '장소: 오전 10시 이후 물결방.'],
    ['시간: 오전 9시.', '시간: 오전 10시부터 오후 1시까지.'],
    ['일정: 12월 14일 오전 9시.', '일정: 12월 15일 오전 10시 이후.'],
    ['필수 준비물: 실내화.', '필수 준비물: 희망자에 한해 손전등.'],
    ['선택 준비물: 손거울.', '여유가 있다면 손전등을 가져와도 됩니다.'],
    ['실내화를 준비하세요.', '신청할 때만 손전등을 준비하기 바랍니다.'],
  ]) assertReview(original, revised);
});

test('a choice or availability cue on a preparation action matches an explicit optional label', () => {
  for (const revised of ['손전등이 있으면 가져와도 됩니다.', '원하면 손전등을 가져와도 됩니다.']) {
    const result = compare('선택 준비물: 손거울.', revised);
    assert.equal(result.status, 'changed');
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(result.confirmed.map(({ field, severity, before, after }) => [field, severity, before, after]),
      [['optional', 3, '손거울', '손전등']]);
  }
});

test('separate absolute clock, date, and preparation changes survive a conditional row', () => {
  const original = '일정: 12월 14일 오전 9시.\r\n장소: 물결방.\r\n필수 준비물: 손거울.';
  const revised = '일정: 12월 15일 오전 10시.\r\n장소: 서리가 내릴 때 온돌방.\r\n필수 준비물: 털실.';
  const result = compare(original, revised);
  assert.equal(result.status, 'needs-review');
  assert.deepEqual(result.confirmed.map(({ field, severity }) => [field, severity]),
    [['date', 1], ['time', 1], ['required', 2]]);
  assert.equal(result.needsReview[0].evidence.revised[0].text, '장소: 서리가 내릴 때 온돌방.');
  assert.equal(compare('오전 9시부터 낭독을 시작합니다.', '오전 10시부터 낭독을 시작합니다.').status, 'changed');
});
