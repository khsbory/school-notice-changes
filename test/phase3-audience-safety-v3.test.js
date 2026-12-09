import assert from 'node:assert/strict';
import test from 'node:test';
import { compareChangedSentences as compare } from '../src/changed-sentences.js';

const layouts = [' ', '\n', '\r\n'];
const evidence = (source, grade, room = 1) => compare(...source, grade, room).cards;
const texts = (cards) => cards.flatMap(({ original, revised }) =>
  [original.map(({ text }) => text), revised.map(({ text }) => text)]);
const pair = (sentences) => sentences.map((sentence) => [sentence]);

function checkPair(source, sentences, grade, room = 1) {
  const cards = evidence(source, grade, room);
  assert.equal(cards.length, 1, `grade ${grade}, class ${room}`);
  assert.deepEqual(texts(cards), pair(sentences));
  for (const [index, side] of ['original', 'revised'].entries()) {
    const [row] = cards[0][side];
    assert.equal(row.side, side);
    assert.equal(source[index].slice(row.start, row.end), row.text);
    for (const span of row.highlights) {
      assert.equal(source[index].slice(span.start, span.end), span.text);
    }
  }
  return cards[0];
}

test('clauses: both editions retain the whole changed occurrence in either direction', () => {
  for (const [first, second] of [[2, 5], [5, 2]]) for (const changedFirst of [false, true]) {
    const sentence = (grade) => changedFirst
      ? `${grade}학년은 별관으로 가며 3학년은 강당에서 대기합니다.`
      : `3학년은 별관으로 가며 ${grade}학년은 강당에서 대기합니다.`;
    const sentences = [sentence(first), sentence(second)];
    const prefix = `🎐 준비를 마칩니다. ${sentences[0]} 잠시 쉬어 갑니다. `;
    const source = sentences.map((value) => prefix + value);
    for (const grade of [2, 3, 5]) {
      const card = checkPair(source, sentences, grade);
      assert.equal(card.original[0].start, prefix.length);
      assert.equal(card.revised[0].start, prefix.length);
    }
    for (const grade of [1, 4, 6]) assert.deepEqual(evidence(source, grade), []);
  }
});

test('clauses: three audiences combine qualifiers across punctuation and conjunctions', () => {
  for (const join of ['습니다, ', '습니다; ', '고 그리고 ', '으며 ']) {
    const sentences = [4, 5].map((grade) =>
      `2학년 2반 및 4반은 표찰을 받${join}` +
      `${grade}학년 3반은 지도를 펴고, 6학년은 종을 울립니다.`);
    for (const [grade, room] of [[2, 2], [2, 4], [4, 3], [5, 3], [6, 8]]) {
      checkPair(sentences, sentences, grade, room);
    }
    for (const [grade, room] of [[1, 2], [2, 3], [4, 1], [5, 4]]) {
      assert.deepEqual(evidence(sentences, grade, room), []);
    }
  }
});

test('clauses: a leading unscoped clause cannot borrow the section audience', () => {
  const sentences = [2, 3].map((room) =>
    `준비를 마치고 1~2학년은 지도를 보고, 4학년 ${room}반은 종을 울립니다.`);
  const source = sentences.map((sentence) => `[6학년] ${sentence}`);
  for (const [grade, room] of [[1, 1], [2, 1], [3, 1], [4, 1], [4, 2], [4, 3], [5, 1], [6, 1]]) {
    checkPair(source, sentences, grade, room);
  }
});

test('clauses: incidental and unresolved grade references leave the whole sentence visible', () => {
  for (const extra of ['4학년 교실에서', '4학년 작품을 보고', '4학년 또는 해당 학급과',
    '7학년과', '준비를 마치고 4학년이 아닌 학생과']) {
    const sentences = ['빨간', '파란'].map((color) =>
      `2학년은 ${extra} ${color} 표찰을 찾습니다.`);
    for (const grade of [2, 4, 6]) checkPair(sentences, sentences, grade);
  }
  const sentences = ['빨간', '파란'].map((color) => `2학년은 ${color} 표찰을 찾습니다.`);
  assert.deepEqual(evidence(sentences, 6), []);
});

test('opener: complete nominal titles scope future sentences in both formats', () => {
  const sentences = ['도장은 2개를 씁니다.', '도장은 3개를 씁니다.'];
  for (const predicate of [' 안내합니다.', ' 알림입니다.', ' 실시합니다.', ' 운영해요.', ' 실시', ' 운영:',
    '을 안내드립니다.', '을 실시합니다.', ' 운영 예정입니다.']) {
    for (const layout of predicate === ' 실시' ? layouts.slice(1) : layouts) {
      const source = sentences.map((sentence) => `\n\t5학년 그림자극${predicate}${layout}${sentence}`);
      checkPair(source, sentences, 5);
      assert.deepEqual(evidence(source, 2), [], predicate);
    }
  }
});

test('opener: audience edits retain both raw titles and inherited evidence', () => {
  const titles = ['2학년 모형 전시 실시합니다.', '5학년 모형 전시 실시합니다.'];
  const sentence = '📦 상자는  4개를 씁니다.';
  for (const layout of layouts) {
    const source = titles.map((title) => `\n${title}${layout}\t${sentence}`);
    for (const grade of [2, 5]) {
      const cards = evidence(source, grade);
      assert.deepEqual(texts(cards), titles.map((title) => [title, sentence]));
      for (const [index, side] of ['original', 'revised'].entries()) {
        for (const row of cards[0][side]) assert.equal(source[index].slice(row.start, row.end), row.text);
      }
    }
    assert.deepEqual(evidence(source, 4), []);
  }
});

test('opener: later declarations, all-school resets and explicit section headings set their own scope', () => {
  const lines = (n) => ['5학년 모형 전시 운영합니다.', `상자는 ${n}개입니다.`,
    '2학년은 전시판을 가져옵니다.', `전시판은 ${n}개입니다.`,
    '전교생은 정문으로 갑니다.', `문은 ${n}시에 엽니다.`,
    '[4학년 2반]', `표찰은 ${n}장입니다.`];
  for (const layout of layouts) for (const reset of ['전교생은', '전 학년은']) {
    const source = [7, 8].map((n) => lines(n).join(layout).replace('전교생은', reset));
    for (const [grade, room, indexes] of [[5, 1, [1, 5]], [2, 1, [3, 5]], [6, 1, [5]], [4, 2, [5, 7]]]) {
      const visible = evidence(source, grade, room).flatMap(({ original }) => original.map(({ text }) => text));
      assert.deepEqual(visible, indexes.map((i) => lines(7)[i]));
    }
  }
});

test('opener: venues, actors, modifiers, later predicates and unscoped notices leave evidence visible', () => {
  const sentences = ['도장은 2개를 씁니다.', '도장은 3개를 씁니다.'];
  for (const lead of [
    '5학년 교실 전시 운영입니다.', '5학년이 전시를 운영합니다.', '5학년 학생들이 전시를 운영합니다.',
    '5학년 전시 안내 자료를 확인합니다.', '5학년 전시 자료는 운영팀에서 받습니다.',
    '준비를 마칩니다. 5학년 모형 전시 운영합니다.', '전시 준비를 마칩니다.',
  ]) for (const layout of layouts) {
    const source = sentences.map((sentence) => [lead, sentence].join(layout));
    checkPair(source, sentences, 3);
  }
});

test('opener: a grade named as an actor or venue does not hide the opening sentence', () => {
  for (const [actor, predicate] of [
    ['5학년이', '운영합니다.'], ['5학년 학생들이', '운영합니다.'], ['5학년 학생회가', '운영합니다.'],
    ['5학년 교실에서', '운영합니다.'], ['5학년 교실', '운영입니다.'], ['5학년 학부모', '안내입니다.'],
  ]) {
    const sentences = ['전시', '축제'].map((event) => `${actor} ${event} ${predicate}`);
    for (const layout of layouts) {
      const source = sentences.map((sentence) => [sentence, '표찰을 확인합니다.'].join(layout));
      checkPair(source, sentences, 3);
    }
  }
});

test('follow-on: adjacent explicit references and repeated event terms inherit once', () => {
  for (const [intro, reference] of [
    ['2~3학년은 유리 공예 체험을 합니다.', '이 체험은'],
    ['2~3학년은 유리 공예 체험에 참여합니다.', '그 공예 체험은'],
    ['2~3학년은 유리 공예 체험을 합니다.', '해당 체험은'],
    ['2~3학년은 유리 공예 체험을 합니다.', '해당 체험의 장소는'],
    ['2~3학년은 유리 공예 체험을 합니다.', '유리 공예 체험은'],
    ['2~3학년은 세공을 합니다.', '세공은'],
  ]) {
    const sentences = ['강당', '도서관'].map((place) => `${reference} ${place}에서 합니다.`);
    for (const layout of layouts) {
      const source = sentences.map((sentence) => [intro, sentence].join(layout));
      for (const grade of [2, 3]) checkPair(source, sentences, grade);
      assert.deepEqual(evidence(source, 4), [], reference);
    }
  }
});

test('follow-on: generic, independent, disjoint and nonadjacent references remain visible', () => {
  const intro = '2~3학년은 유리 공예 체험을 합니다.';
  for (const [before, lead, blank] of [
    [intro, '안내는'], [intro, '해당 장소는'], [intro, '시간은'], [intro, '그것은'],
    [intro, '해당 행사는'], [intro, '보호자는'], [intro, '보호자가 이 체험을'],
    [intro, '해당 체험은 보호자가'], ['2~3학년은 유리 공예 체험을 설명합니다.', '해당 체험은'],
    [intro, '해당 체험은 내일 시작하고 보호자는'], ['2~3학년은 세부안내를 합니다.', '해당 세부안내는'],
    [intro, '전 학년은'], [intro, '4학년은'], [intro, '이 체험은', true],
    [intro + ' 해당 체험은 시작합니다.', '해당 체험은'],
    ['2학년은 유리 공예 체험을 하고 6학년은 합창 연습을 합니다.', '해당 체험은'],
  ]) for (const layout of blank ? layouts.slice(1) : layouts) {
    const sentences = ['강당', '도서관'].map((place) => `${lead} ${place}에서 기다립니다.`);
    const source = sentences.map((sentence) => [before, sentence].join(blank ? layout.repeat(2) : layout));
    checkPair(source, sentences, 4);
  }
});
