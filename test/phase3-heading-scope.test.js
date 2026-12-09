import assert from 'node:assert/strict';
import test from 'node:test';
import { compareChangedSentences as compare } from '../src/changed-sentences.js';

const formats = [' ', '\n', '\r\n'];
const paired = (before, after) => [[before], [after]];
const evidence = (before, after, grade, room = 1) => compare(before, after, grade, room).cards
  .map(({ original, revised }) => [original.map(({ text }) => text), revised.map(({ text }) => text)]);

for (const [construction, before, after, interrupts] of [
  ['object and location', '꾸러미를 별관에 놓습니다.', '꾸러미를 자료실에 놓습니다.'],
  ['modified object and recipient', '접은 지도를 안내원에게 건넵니다.', '접은 지도를 자원봉사자에게 건넵니다.', true],
  ['complement and topic', '보호자에게도 일정을 보냅니다.', '보호자에게도 약도를 보냅니다.', true],
  ['topic', '표찰은 왼쪽에 붙입니다.', '표찰은 오른쪽에 붙입니다.'],
  ['subject', '담당자가 본관에서 기다립니다.', '담당자가 별관에서 기다립니다.', true],
]) {
  test(`a joined heading preserves source spans for a body beginning with ${construction}`, () => {
    for (const separator of formats) for (const heading of [
      '■ 3학년 안내', '□3학년 안내', '● 3학년 안내', '◆ 3학년 안내', '▶️ 3학년 안내',
      '※ 3학년 안내', '- 3학년 안내', '· 3학년 안내', '7. 3학년 안내', '12) 3학년 안내',
      '(3) 3학년 안내', '[3학년]', '【3학년 안내】', '［3학년 안내］', '<3학년 안내>',
      '3학년 대상', '3학년 안내:',
    ]) {
      const notice = (body) => ['🧩 준비를 마칩니다.', heading, body].join(separator);
      const source = [notice(before), notice(after)];
      const context = `${heading} with ${JSON.stringify(separator)}`;
      assert.deepEqual(evidence(...source, 5), interrupts ? [paired(before, after)] : [], context);
      assert.deepEqual(evidence(...source, 3), [paired(before, after)], context);
      const [card] = compare(...source, 3, 1).cards;
      for (const [index, side] of ['original', 'revised'].entries()) {
        const [row] = card[side];
        assert.equal(row.start, source[index].indexOf(row.text), context);
        assert.equal(source[index].slice(row.start, row.end), row.text, context);
      }
    }
  });
}

test('a joined common heading resets a marked audience after a one-sentence override', () => {
  const local = paired('도장을 왼쪽에 찍습니다.', '도장을 오른쪽에 찍습니다.');
  const override = paired('5학년은 끈을 받습니다.', '5학년은 고리를 받습니다.');
  const inherited = paired('봉투를 교실로 가져옵니다.', '봉투를 자료실로 가져옵니다.');
  const common = paired('책을 대여합니다.', '우산을 대여합니다.');
  for (const separator of formats) {
    const notice = (side) => ['■ 3학년 안내', local[side][0], override[side][0], inherited[side][0],
      '※ 공통 안내', common[side][0]].join(separator);
    assert.deepEqual(evidence(notice(0), notice(1), 3), [local, inherited, common]);
    assert.deepEqual(evidence(notice(0), notice(1), 5), [override, common]);
    assert.deepEqual(evidence(notice(0), notice(1), 6), [common]);
  }
});

test('an unmarked announcement modifier and a particle inside a word leave changes visible', () => {
  for (const [before, after] of [
    ['3학년 안내 자료를 확인하세요.', '3학년 안내 자료를 제출하세요.'],
    ['3학년 안내 자료를 교실에 둡니다.', '3학년 안내 자료를 별관에 둡니다.'],
    ['■ 3학년 안내 안내문을 읽습니다.', '■ 3학년 안내 안내문을 옮깁니다.'],
    ['■ 3학년 안내 문자가이드 확인 바랍니다.', '■ 3학년 안내 문자가이드 참고 바랍니다.'],
  ]) {
    assert.deepEqual(evidence(before, after, 5), [paired(before, after)]);
  }
});

for (const [family, headings] of [
  ['symbol', ['■ 2학년 판화 안내', '□2학년 판화 안내', '● 2학년 판화 안내', '◆ 2학년 판화 안내',
    '▶ 2학년 판화 안내', '▶️ 2학년 판화 안내', '※ 2학년 판화 안내', '- 2학년 판화 안내', '· 2학년 판화 안내']],
  ['numerical', ['1. 2학년 판화 안내', '12) 2학년 판화 안내', '(3) 2학년 판화 안내']],
  ['enclosed', ['[2학년]', '【2학년 판화 안내】', '［2학년］', '<2학년 판화 안내>']],
  ['declaration', ['2학년 판화 안내', '2학년 판화 대상', '2학년 판화 대상:', '2학년 판화 안내.']],
]) {
  test(`${family} headings scope both layouts at the start and after a sentence`, () => {
    const before = '잉크는 파란색을 씁니다.';
    const after = '잉크는 초록색을 씁니다.';
    for (const separator of formats) for (const heading of headings) for (const lead of [[], ['재료를 점검합니다.']]) {
      const notice = (body) => [...lead, heading, body].join(separator);
      assert.deepEqual(evidence(notice(before), notice(after), 5), [], heading);
      assert.deepEqual(evidence(notice(before), notice(after), 2), [paired(before, after)], heading);
    }
  });
}

test('transitions replace scope for same, different and unscoped headings', () => {
  const first = paired('종이는 4장을 받습니다.', '종이는 5장을 받습니다.');
  const next = paired('고무판은 2장을 받습니다.', '고무판은 3장을 받습니다.');
  for (const separator of formats) for (const [heading, grades] of [
    ['(2) 2학년 실습 대상', [2]], ['<4학년 실습 안내>', [4]], ['◆ 재료 배부 안내', [2, 4, 6]],
    ['■ 정리 순서:', [2, 4, 6]], ['남은 재료 안내', [2, 4, 6]],
  ]) {
    const make = (side) => ['■ 2학년 판화 안내', first[side][0], heading, next[side][0]].join(separator);
    for (const grade of [2, 4, 6]) {
      assert.deepEqual(evidence(make(0), make(1), grade), [
        ...(grade === 2 ? [first] : []), ...(grades.includes(grade) ? [next] : []),
      ], `${heading}, grade ${grade}`);
    }
  }
});

test('override applies to one sentence, then the heading class applies again', () => {
  for (const separator of formats) for (const cue of ['4학년은 ', '4학년: ', '대상: 4학년은 ', '전 학년은 ']) {
    const override = paired(cue + '찰흙을 2덩이 받습니다.', cue + '찰흙을 3덩이 받습니다.');
    const inherited = paired('도구는 5개를 준비합니다.', '도구는 7개를 준비합니다.');
    const make = (side) => ['[2학년 3반]', override[side][0], inherited[side][0]].join(separator);
    assert.deepEqual(evidence(make(0), make(1), 2, 3), [...(cue.startsWith('전') ? [override] : []), inherited]);
    assert.deepEqual(evidence(make(0), make(1), 4), [override]);
    assert.deepEqual(evidence(make(0), make(1), 2, 1), cue.startsWith('전') ? [override] : []);
  }
});

test('a class-only override leaves its own body and the following body visible school-wide', () => {
  for (const separator of formats) {
    const override = paired('4반은 분필을 2개 받습니다.', '4반은 분필을 3개 받습니다.');
    const next = paired('수건은 8장을 꺼냅니다.', '수건은 9장을 꺼냅니다.');
    const make = (side) => ['[2학년 3반]', override[side][0], next[side][0]].join(separator);
    for (const [grade, room] of [[2, 4], [2, 3], [4, 4]]) {
      assert.deepEqual(evidence(make(0), make(1), grade, room), [override, next]);
    }
  }
});

test('bare marked audiences keep class scope and accept compact numbered headings', () => {
  const change = paired('상자는 4번 선반에 둡니다.', '상자는 6번 선반에 둡니다.');
  for (const separator of formats) for (const heading of ['■ 3학년 2반', '1. 3학년 2반', '(2) 3학년 2반']) {
    const notice = (side) => [heading, change[side][0]].join(separator);
    assert.deepEqual(evidence(notice(0), notice(1), 3, 2), [change]);
    assert.deepEqual(evidence(notice(0), notice(1), 3, 1), [], heading);
    assert.deepEqual(evidence(notice(0), notice(1), 4, 2), [], heading);
  }
  for (const separator of formats) {
    const notice = (side) => ['[3학년]', '2.공구 반납 안내', change[side][0]].join(separator);
    assert.deepEqual(evidence(notice(0), notice(1), 4), [change]);
    const range = (side) => ['■ 2학년 - 4학년 공구 안내', change[side][0]].join(separator);
    assert.deepEqual(evidence(range(0), range(1), 3), [change]);
    assert.deepEqual(evidence(range(0), range(1), 5), []);
  }
});

test('uncertain headings, direct declarations and boundaries fail open', () => {
  const before = '돋보기는 8개를 빌립니다.';
  const after = '돋보기는 9개를 빌립니다.';
  for (const separator of formats) for (const heading of [
    '※ 일부 학급 관찰 안내', '■ 2학년 또는 해당 학급 대상', '<4~2학년 관찰 안내>',
    '◆ 3학년 실습', '■ 3학년 교실 안내', '● 3학년 안내 문서를 나눕니다.',
  ]) {
    const notice = (body) => ['[5학년]', '돋보기를 꺼냅니다.', heading, body].join(separator);
    for (const grade of [2, 6]) {
      const [card] = evidence(notice(before), notice(after), grade);
      assert.ok(card?.[0][0]?.endsWith(before) && card?.[1][0]?.endsWith(after), heading);
    }
  }
  for (const separator of formats) {
    const uncertain = paired('4학년과 해당 학급은 잎을 2장 모읍니다.', '4학년과 해당 학급은 잎을 3장 모읍니다.');
    const next = paired(before, after);
    const make = (side) => ['[5학년]', uncertain[side][0], next[side][0]].join(separator);
    for (const grade of [5, 6]) {
      const rows = evidence(make(0), make(1), grade);
      assert.deepEqual(rows.flatMap(([old]) => old), [uncertain[0][0], next[0][0]]);
      assert.deepEqual(rows.flatMap(([, revised]) => revised), [uncertain[1][0], next[1][0]]);
    }
  }
});

test('body preserves compact dates, decimals, numbered prose, locations and inline marks', () => {
  for (const separator of formats) for (const [before, after] of [
    ['2044-06-07에 수확합니다.', '2044-06-08에 수확합니다.'],
    ['2044. 6. 7.에 모종을 심습니다.', '2044. 6. 8.에 모종을 심습니다.'],
    ['2.5리터를 붓습니다.', '3.5리터를 붓습니다.'],
    ['1. 가격은 2.5만원입니다.', '1. 가격은 3.5만원입니다.'],
    ['2) 2044-06-07에 기록합니다.', '2) 2044-06-08에 기록합니다.'],
    ['(4) 10:15에 환기합니다.', '(4) 10:45에 환기합니다.'],
    ['3학년 온실 앞에서 삽을 씁니다.', '3학년 온실 앞에서 호미를 씁니다.'],
    ['봉투에 ■ 3학년 표식을 그립니다.', '봉투에 ■ 3학년 표식을 붙입니다.'],
    ['방송에서 - 3학년 안내 시간이 바뀌었다고 말합니다.', '방송에서 - 3학년 안내 장소가 바뀌었다고 말합니다.'],
    ['용지에 <3학년 안내>를 적습니다.', '용지에 <3학년 안내>를 지웁니다.'],
  ]) {
    const notice = (body) => ['▶️ 5학년 모종 안내', '온실에 들어갑니다.' + body].join(separator);
    assert.deepEqual(evidence(notice(before), notice(after), 5), [paired(before, after)]);
    assert.deepEqual(evidence(notice(before), notice(after), 3), before.includes('3학년') ? [paired(before, after)] : []);
  }
});

test('changed relevance keeps both raw sides, UTF-16 spans and conditional flags', () => {
  const sentence = '비가 오면  6번 온실로 갑니다.';
  for (const separator of formats) for (const revisedHeading of ['▶️ 4학년 재배 안내', '(2) 4학년 관찰 대상']) {
    const headings = ['▶️ 2학년 재배 안내', revisedHeading];
    const sources = headings.map((heading) =>
      ['🪴 준비를 마칩니다.', heading, `\t${sentence}`].join(separator));
    assert.deepEqual(evidence(...sources, 6), []);
    for (const grade of [2, 4]) {
      const { cards } = compare(...sources, grade, 1);
      assert.equal(cards.length, 1);
      assert.equal(cards[0].conditional, true);
      for (const [index, side] of ['original', 'revised'].entries()) {
        const rows = cards[0][side];
        assert.deepEqual(rows.map(({ text }) => text), [headings[index], sentence]);
        assert.equal(rows[1].conditional, true);
        for (const row of rows) {
          assert.equal(row.side, side);
          assert.equal(row.start, sources[index].indexOf(row.text));
          assert.equal(sources[index].slice(row.start, row.end), row.text);
          for (const mark of row.highlights) assert.equal(sources[index].slice(mark.start, mark.end), mark.text);
        }
      }
    }
  }
});

test('inserting and removing an audience heading keeps both copies of a re-scoped sentence', () => {
  const sentence = '표본은 유리 상자에 둡니다.';
  const heading = '● 3학년 표본 안내';
  for (const separator of formats) {
    const scoped = heading + separator + sentence;
    for (const grade of [3, 5]) {
      assert.deepEqual(evidence(sentence, scoped, grade), [[[sentence], [heading, sentence]]]);
      assert.deepEqual(evidence(scoped, sentence, grade), [[[heading, sentence], [sentence]]]);
    }
  }
});
