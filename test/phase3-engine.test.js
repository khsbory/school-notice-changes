import assert from 'node:assert/strict';
import test from 'node:test';
import { compareChangedSentences as compare } from '../src/changed-sentences.js';

function sides(result) {
  return (result.cards ?? []).map(({ original, revised }) => [
    original.map(({ text }) => text), revised.map(({ text }) => text),
  ]);
}

test('alignment retains split, merge, addition and deletion around exact anchors', () => {
  const before = '종이 배를 접고 이름을 씁니다. 🧩 그대로. 전에만 있던 글. 그대로. 마칠 때 북을 칩니다. 이어서 인사합니다.';
  const after = '종이 배를 접습니다. 이름을 씁니다. 🧩 그대로. 그대로. 새로 넣은 글. 그대로 끝. 북을 치고 인사합니다.';
  const result = compare(before, after, 2, 1);
  const evidence = (result.cards ?? []).flatMap(({ original, revised }) => [...original, ...revised]);
  assert.ok(evidence.some(({ text }) => text === '이름을 씁니다.'));
  assert.ok(evidence.some(({ text }) => text === '이어서 인사합니다.'));
  assert.ok(evidence.every(({ start, end, text, side }) =>
    (side === 'original' ? before : after).slice(start, end) === text));
  assert.deepEqual(sides(compare('앞. 지움. 중간. 뒤.', '앞. 중간. 추가. 뒤.', 2, 1)),
    [[['지움.'], []], [[], ['추가.']]]);
});

test('school-wide rewrites pair complete split and merged evidence around unchanged text', () => {
  for (const [single, split] of [
    [['강당에서 모여 사진을 찍습니다.'], ['체육관에서 모입니다.', '단체 사진을 찍습니다.']],
    [['별관에서 순서대로 서명합니다.'], ['본관에서 줄을 섭니다.', '대표 이름을 적습니다.']],
    [['복도에서 지도와 표를 봅니다.'], ['교실에서 약도를 봅니다.', '모둠 표를 확인합니다.']],
  ]) {
    for (const separator of [' ', '\n', '\r\n']) {
      for (const editions of [[single, split], [split, single]]) {
        const notices = editions.map((rows) => ['공통 안내.', ...rows, '행사가 끝납니다.'].join(separator));
        const expected = editions.map((rows, edition) => rows.map((text) => {
          const start = notices[edition].indexOf(text);
          return { text, start, end: start + text.length, side: edition === 0 ? 'original' : 'revised' };
        }));
        for (let grade = 1; grade <= 6; grade++) {
          const { cards } = compare(...notices, grade, 2);
          assert.deepEqual(cards.map(({ original, revised }) => [original, revised].map((rows) =>
            rows.map(({ text, start, end, side }) => ({ text, start, end, side })))), [expected],
          JSON.stringify(notices));
        }
      }
    }
  }
});

test('school-wide rewrite evidence stays separate from changes with distinct grade scope', () => {
  const before = '강당에서 모여 사진을 찍습니다. 2학년은 바구니를 받습니다. 4학년은 연필을 받습니다.';
  const after = '체육관에서 모입니다. 단체 사진을 찍습니다. 2학년은 상자를 받습니다. 4학년은 붓을 받습니다.';
  const shared = [['강당에서 모여 사진을 찍습니다.'], ['체육관에서 모입니다.', '단체 사진을 찍습니다.']];
  assert.deepEqual(sides(compare(before, after, 2, 1)), [
    shared, [['2학년은 바구니를 받습니다.'], ['2학년은 상자를 받습니다.']],
  ]);
  assert.deepEqual(sides(compare(before, after, 4, 1)), [
    shared, [['4학년은 연필을 받습니다.'], ['4학년은 붓을 받습니다.']],
  ]);
  assert.deepEqual(sides(compare(before, after, 6, 1)), [shared]);
});

test('repeated rows keep source-local IDs and UTF-16 offsets', () => {
  const before = '🧪 시작. 같은 기록. 고정. 같은 기록.';
  const after = '🧪 시작. 같은 기록. 고정. 다른 기록.';
  const { cards = [] } = compare(before, after, 1, 1);
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0].original.map(({ start, end, text }) => [start, end, text]),
    [[before.lastIndexOf('같은 기록.'), before.length, '같은 기록.']]);
  assert.notEqual(cards[0].original[0].id, cards[0].revised[0].id);
});

test('long input preserves late changes when the exact alignment budget is bounded', () => {
  const before = Array.from({ length: 1100 }, (_, i) => `기록 ${i}입니다.`).join(' ');
  const after = '새 기록. ' + before.replace('기록 1099입니다.', '마지막 기록입니다.');
  assert.deepEqual(sides(compare(before, after, 6, 1)),
    [[[], ['새 기록.']], [['기록 1099입니다.'], ['마지막 기록입니다.']]]);
});

test('audience declarations work with joined headings, ranges, class lists and resets', () => {
  const make = (a, b, c) => `[2학년 – 4학년 3반] 시각은 ${a}시입니다. [저학년] 창고는 ${b}번입니다. [전 학년] 문은 ${c}시에 엽니다.`;
  const run = (grade, room) => sides(compare(make(7, 2, 8), make(9, 4, 10), grade, room)).flat(2);
  assert.equal(run(4, 3).length, 4);
  assert.equal(run(4, 1).length, 2);
  assert.equal(run(2, 3).length, 6);
  assert.equal(run(5, 3).length, 2);
  assert.deepEqual(sides(compare('1반과 3반은 약도를 봅니다.', '1반과 3반은 사진을 봅니다.', 6, 2)),
    [[['1반과 3반은 약도를 봅니다.'], ['1반과 3반은 사진을 봅니다.']]]);
});

test('audience switches carry both sides of identical bodies and do not leak a different section', () => {
  const before = '[1학년] 두 시입니다. [6학년] 바구니를 둡니다.';
  const after = '[4학년] 두 시입니다. [6학년] 상자를 둡니다.';
  const expected = [[['[1학년]', '두 시입니다.'], ['[4학년]', '두 시입니다.']]];
  assert.deepEqual(sides(compare(before, after, 1, 2)), expected);
  assert.deepEqual(sides(compare(before, after, 4, 2)), expected);
  assert.deepEqual(sides(compare(before, after, 2, 2)), []);
});

test('unrelated scope runs cannot make a neighboring hidden deletion relevant', () => {
  const before = '1학년은 음원을 받습니다. 4학년은 낱말 카드를 받습니다.';
  const after = '4학년은 그림 카드를 받습니다.';
  assert.deepEqual(sides(compare(before, after, 4, 2)),
    [[['4학년은 낱말 카드를 받습니다.'], ['4학년은 그림 카드를 받습니다.']]]);
  assert.deepEqual(sides(compare(before, after, 1, 2)), [[['1학년은 음원을 받습니다.'], []]]);
});

test('ambiguity and incidental references cannot suppress evidence', () => {
  for (const [before, after] of [
    ['[3학년] 5학년 중 일부는 수영합니다.', '[3학년] 5학년 중 일부는 달립니다.'],
    ['2학년 및 해당 반은 계단을 이용합니다.', '2학년 및 해당 반은 경사로를 이용합니다.'],
    ['2학년을 돕는 자원봉사자는 계단을 씁니다.', '2학년을 돕는 자원봉사자는 경사로를 씁니다.'],
    ['[2학년] 기록. [서류 안내] 도장을 찍습니다.', '[2학년] 기록. [서류 안내] 서명을 합니다.'],
  ]) assert.equal(sides(compare(before, after, 6, 1)).flat(2).length, 2);
  assert.equal(sides(compare('검사는 2학년만 참여합니다.', '검사는 4학년만 참여합니다.', 5, 1)).length, 0);
});

test('multiline continuation retains a declared class and paragraph starts can reset it', () => {
  const make = (a, b) => `4학년 2반 안내\r\n앞쪽 줄을 봅니다.\r\n${a}번에서 기다립니다.\r\n\r\n전체 행사 안내\r\n${b}번으로 옮깁니다.`;
  assert.deepEqual(sides(compare(make(2, 3), make(4, 5), 4, 1)),
    [[['3번으로 옮깁니다.'], ['5번으로 옮깁니다.']]]);
});

test('highlights contain only changed date, time, number or location tokens at exact spans', () => {
  const make = (day, time, room, count, verb) =>
    `사진 촬영 안내 촬영은 2041. 5. ${day}. 오전 ${time}에 ${room}에서 합니다. ${count}장을 ${verb}.`;
  const before = make(3, '9:00', '방송실', 2, '가져오세요');
  const after = make(6, '9:30', '자료실', 4, '나눠주세요');
  const result = compare(before, after, 2, 2);
  assert.deepEqual((result.cards ?? []).flatMap(({ revised }) => revised.map(({ text }) => text)),
    ['촬영은 2041. 5. 6. 오전 9:30에 자료실에서 합니다.', '4장을 나눠주세요.']);
  for (const side of ['original', 'revised']) {
    const source = side === 'original' ? before : after;
    const highlights = result.cards.flatMap((card) => card[side].flatMap((item) => item.highlights));
    assert.deepEqual(highlights.map(({ kind, text }) => [kind, text]),
      side === 'original'
        ? [['date', '2041. 5. 3.'], ['time', '오전 9:00'], ['place', '방송실'], ['number', '2']]
        : [['date', '2041. 5. 6.'], ['time', '오전 9:30'], ['place', '자료실'], ['number', '4']]);
    assert.ok(highlights.every(({ start, end, text }) => source.slice(start, end) === text));
  }
});

test('generic condition markers flag evidence and leave it visible without guessing a place or bonus', () => {
  for (const cue of ['신호가 들리면', '버스가 멈출 때', '접수되는 경우에는', '정전 시에는']) {
    const { cards = [] } = compare(`${cue} 안내문에서 지침을 봅니다.`, `${cue} 설명서에서 내용을 봅니다.`, 1, 1);
    assert.equal(cards[0]?.conditional, true, cue);
    assert.deepEqual(cards[0].revised[0].highlights, []);
    assert.equal(cards[0].bonus, undefined);
  }
});

test('bonus is available for a standalone explicit label with verified values only', () => {
  const valid = compare('시간: 09:05', '시간: 10:35', 1, 1).cards ?? [];
  assert.deepEqual(valid[0]?.bonus, { kind: 'time', before: '09:05', after: '10:35' });
  for (const [before, after] of [
    ['시간: 09:05', '시간: 29:35'],
    ['시간: 09:05', '시간: 10:35 이후'],
    ['다른 내용: 09:05', '다른 내용: 10:35'],
    ['시간: 09:05', '시각은 10:35입니다.'],
  ]) assert.equal(compare(before, after, 1, 1).cards[0]?.bonus, undefined);
});

test('a rewritten audience switch retains both locations when the instruction corresponds', () => {
  const before = '2학년은 별관에서 모입니다. 6학년은 음악을 듣습니다.';
  const after = '4학년은 본관에서 모입니다. 6학년은 영상을 봅니다.';
  assert.deepEqual(sides(compare(before, after, 4, 1)),
    [[['2학년은 별관에서 모입니다.'], ['4학년은 본관에서 모입니다.']]]);
});

test('a paragraph label continues across lines and expires at a blank paragraph', () => {
  const make = (a, b) => `2학년: 자리에 앉습니다.\n차례는 ${a}번입니다.\n\n문은 ${b}시에 엽니다.`;
  assert.deepEqual(sides(compare(make(7, 8), make(9, 10), 4, 1)),
    [[['문은 8시에 엽니다.'], ['문은 10시에 엽니다.']]]);
});

test('labeled audiences combine class qualifiers without hiding ambiguous groups', () => {
  const a = '대상: 3학년 2반과 4반\n입구에서 모입니다.';
  const b = '대상: 3학년 2반과 4반\n교실에서 모입니다.';
  assert.equal(sides(compare(a, b, 3, 4)).flat(2).length, 2);
  assert.deepEqual(sides(compare(a, b, 3, 3)), []);
  assert.deepEqual(sides(compare(a, b, 4, 2)), []);
  const uncertain = (verb) => '2학년 학생과 보호자는 함께 ' + verb + '.';
  assert.equal(sides(compare(uncertain('걷습니다'), uncertain('달립니다'), 6, 1)).flat(2).length, 2);
});

test('Korean count words and decimal numbers are numeric without treating duration as a clock', () => {
  const before = '2.5미터 끈 세 개를 3시간 빌립니다.';
  const after = '4.5미터 끈 두 개를 4시간 빌립니다.';
  const [card] = compare(before, after, 1, 1).cards;
  assert.deepEqual(card.original[0].highlights.map(({ kind, text }) => [kind, text]),
    [['number', '2.5'], ['number', '세'], ['number', '3']]);
});

test('bounded alignment still anchors repeated rows with edits at both ends', () => {
  const middle = '가운데 기록. 다시 확인. '.repeat(600);
  const before = '처음 내용. ' + middle + '끝 내용.';
  const after = '새 첫 내용. ' + middle + '새 마지막 내용.';
  assert.deepEqual(sides(compare(before, after, 3, 1)),
    [[['처음 내용.'], ['새 첫 내용.']], [['끝 내용.'], ['새 마지막 내용.']]]);
});

test('incidental participants and their objects interrupt a section scope', () => {
  const make = (verb) => '[5학년] 2학년 작품을 ' + verb + '. 3학년과 교류합니다.';
  for (const grade of [2, 5, 6]) {
    assert.deepEqual(sides(compare(make('비교합니다'), make('감상합니다'), grade, 1)),
      [[['2학년 작품을 비교합니다.'], ['2학년 작품을 감상합니다.']]]);
  }
  const partners = (verb) => '[5학년] 3학년과 ' + verb + '.';
  assert.deepEqual(sides(compare(partners('교류합니다'), partners('연습합니다'), 3, 1)),
    [[['3학년과 교류합니다.'], ['3학년과 연습합니다.']]]);
});

test('joined labeled audience headings and later unlabeled headings form separate sections', () => {
  const make = (first, second) => '대상: 4학년 2반 실내에서 ' + first + '. 별도 공지: ' + second + '.';
  const before = make('노래합니다', '연락합니다');
  const after = make('연습합니다', '귀가합니다');
  assert.deepEqual(sides(compare(before, after, 1, 1)), [[['연락합니다.'], ['귀가합니다.']]]);
  assert.deepEqual(sides(compare(before, after, 4, 2)).flat(2),
    ['실내에서 노래합니다.', '실내에서 연습합니다.', '연락합니다.', '귀가합니다.']);
});

test('a dotted date stays inside a sentence before a bare predicate', () => {
  const make = (day) => '행사는 2042. 4. ' + day + '. 열립니다. 장소는 그대로입니다.';
  assert.deepEqual(sides(compare(make(4), make(7), 1, 1)),
    [[['행사는 2042. 4. 4. 열립니다.'], ['행사는 2042. 4. 7. 열립니다.']]]);
});

test('large alternating scope switches preserve corresponding evidence on both sides', () => {
  const source = Array.from({ length: 180 }, (_, i) => [
    '2학년은 봉투 ' + i + '개를 받습니다.', '5학년은 그림 ' + i + '번을 봅니다.',
  ]).flat().join(' ');
  const revised = source.replaceAll('2학년', '4학년').replaceAll('그림', '사진');
  const { cards } = compare(source, revised, 4, 1);
  assert.equal(cards.length, 180);
  assert.ok(cards.every(({ original, revised }) => original[0]?.text.startsWith('2학년') &&
    revised[0]?.text.startsWith('4학년')));
});
