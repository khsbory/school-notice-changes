import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareReadingOrder } from '../src/comparison.js';

test('English grade heading inherits a complete conditional sentence with a.m.', () => {
  const original = 'Grade 2:\nIf it rains, meet at 9 a.m. in the gym.';
  const revised = 'Grade 2:\nIf it rains, meet at 10 a.m. in the library.';
  const result = compareReadingOrder(original, revised, 2, 1);
  assert.equal(result.defaultCards[0].tier, 1);
  assert.equal(result.defaultCards[0].conditional, true);
  assert.equal(result.defaultCards[0].revised[0].text, revised.split('\n')[1]);
  assert.equal(compareReadingOrder(original, revised, 4, 1).otherGradeCards.length, 1);
});

import { readFileSync } from 'node:fs';
import { chooseLanguage, messages } from '../web/i18n.js';
const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
const fixtures = readJson('../fixtures/english-development.json');

for (const [index, [original, revised, grade, room, tier, condition]] of fixtures.entries()) {
  test('synthetic English development pair ' + (index + 1), () => {
    const result = compareReadingOrder(original, revised, grade, room);
    const cards = [...result.defaultCards, ...result.otherGradeCards];
    assert.equal(cards.length, 1);
    assert.equal(cards[0].tier, tier);
    assert.equal(cards[0].conditional, condition);
    assert.equal(cards[0].original.length, 1);
    assert.equal(cards[0].revised.length, 1);
    for (const [text, span] of [[original, cards[0].original[0]], [revised, cards[0].revised[0]]]) {
      assert.equal(text.slice(span.start, span.end), span.text);
      assert.ok(text.endsWith(span.text) || text.includes(span.text + '\n'));
    }
  });
}

test('field trip example orders selected, schoolwide, other grade for both selections', () => {
  const [[original, revised]] = readJson('../web/english-examples.json');
  for (const [grade, selected, other] of [[2, 'If it rains', 'Return permission'], [4, 'Return permission', 'If it rains']]) {
    const result = compareReadingOrder(original, revised, grade, 1);
    assert.deepEqual(result.defaultCards.map((card) => card.tier), [1, 2]);
    assert.ok(result.defaultCards[0].revised[0].text.startsWith(selected));
    assert.ok(result.defaultCards[1].revised[0].text.startsWith('Bring a packed lunch'));
    assert.ok(result.otherGradeCards[0].revised[0].text.startsWith(other));
  }
});

test('language preference and message counts', () => {
  assert.equal(chooseLanguage('?lang=en', 'ko-KR'), 'en');
  assert.equal(chooseLanguage('?lang=ko', 'en-US'), 'ko');
  assert.equal(chooseLanguage('', 'ko-KR'), 'ko');
  assert.equal(chooseLanguage('', 'fr-FR'), 'en');
  assert.equal(chooseLanguage('?lang=xx', 'en-US'), 'en');
  assert.equal(messages('en').count('바뀐 문장 묶음', 2), '2 changed sentence groups');
});

test('English PDF button accessible names preserve the visible label and distinguish notices', () => {
  const { t } = messages('en');
  const label = t('PDF에서 불러오기');
  assert.equal(label, 'Import from PDF');
  assert.equal(t('원문 PDF에서 불러오기'), `${label} (original notice)`);
  assert.equal(t('수정본 PDF에서 불러오기'), `${label} (revised notice)`);
  for (const key of ['PDF에서 불러오기', '원문 PDF에서 불러오기', '수정본 PDF에서 불러오기']) {
    assert.equal(messages('ko').t(key), key);
  }
});


test('Korean notice dispatch preserves the original parser result', async () => {
  const korean = await import('../src/changed-sentences.js');
  const original = '2학년은 오전 9시에 모입니다. 4학년은 책을 2권 가져옵니다.';
  const revised = '2학년은 오전 10시에 모입니다. 4학년은 책을 3권 가져옵니다.';
  for (const grade of [1, 2, 4, 6]) {
    assert.deepEqual(compareReadingOrder(original, revised, grade, 1),
      korean.compareReadingOrder(original, revised, grade, 1));
  }
});

test('class-only declarations retain distinct scope without guessing a grade', () => {
  for (const [first, second] of [['Class 1', 'Class 2'], ['Room 5', 'Room 6']]) {
    const original = `${first}:\nBring a folder.`;
    const revised = `${second}:\nBring a folder.`;
    for (const grade of [1, 2, 6]) {
      for (const room of [1, 2, 5, 6]) {
        const result = compareReadingOrder(original, revised, grade, room);
        assert.equal(result.otherGradeCards.length, 0);
        assert.ok(result.defaultCards.every((card) => card.tier === 2 && card.audienceUnspecified));
        assert.ok(result.defaultCards.some((card) => card.revised.some((span) => span.text === 'Bring a folder.')));
      }
    }
  }
});

test('single grade heading supplies grade context for explicit class declarations', () => {
  for (const declaration of ['Class 1\n', 'Room 1\n', 'Class 1:\n', 'Class 1: ', 'Room 1:\n', 'Room 1: ', 'Class 1 students must ', 'Students in Room 1 must ']) {
    const original = `Grade 2:\n${declaration}Bring a red folder.`;
    const revised = `Grade 2:\n${declaration}Bring a blue folder.`;
    const selected = compareReadingOrder(original, revised, 2, 1);
    assert.equal(selected.defaultCards.length, 1);
    assert.equal(selected.defaultCards[0].tier, 1);
    assert.equal(selected.defaultCards[0].audienceUnspecified, false);
    assert.equal(compareReadingOrder(original, revised, 2, 2).defaultCards[0].tier, 2);
    assert.equal(compareReadingOrder(original, revised, 3, 1).otherGradeCards.length, 1);
  }
});

test('room locations preserve grade heading scope and class-only declarations under multiple grades remain uncertain', () => {
  const original = 'Grade 2:\nMeet in Room 5 at noon.';
  const revised = 'Grade 2:\nMeet in Room 6 at noon.';
  assert.equal(compareReadingOrder(original, revised, 2, 1).defaultCards[0].tier, 1);
  assert.equal(compareReadingOrder(original, revised, 3, 5).otherGradeCards.length, 1);
  const ambiguous = compareReadingOrder('Grades 2 and 3:\nRoom 5: Bring a pen.', 'Grades 2 and 3:\nRoom 5: Bring a pencil.', 2, 5);
  assert.equal(ambiguous.defaultCards[0].tier, 2);
  assert.equal(ambiguous.defaultCards[0].audienceUnspecified, true);
  const separated = compareReadingOrder('Grade 2:\n\nClass 1: Bring a pen.', 'Grade 2:\n\nClass 1: Bring a pencil.', 2, 1);
  assert.equal(separated.defaultCards[0].tier, 2);
  assert.equal(separated.defaultCards[0].audienceUnspecified, true);
});

test('short when and once clauses are conditional, while frequency expressions are ordinary', () => {
  for (const [suffix, conditional] of [['when ready.', true], ['once approved.', true], ['once daily.', false], ['once a week.', false], ['once each week.', false], ['when to leave.', false]]) {
    const result = compareReadingOrder(`Return the red form ${suffix}`, `Return the blue form ${suffix}`, 2, 1);
    assert.equal(result.defaultCards[0].conditional, conditional, suffix);
  }
});
