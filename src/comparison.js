import * as korean from './changed-sentences.js';
import * as english from './english-notices.js';

const rules = (...texts) => texts.some((text) => /[\p{Script=Hangul}]/u.test(text)) ? korean : english;

export function noticeInputError(text) {
  return rules(text).noticeInputError(text);
}

export function compareReadingOrder(original, revised, grade, classNumber) {
  const engine = rules(original, revised);
  // Kindergarten is outside the Korean grade system. Keep every Korean change visible.
  if (engine === korean && grade === 0) {
    const result = korean.compareReadingOrder(original, revised, 1, classNumber);
    return { defaultCards: [...result.defaultCards, ...result.otherGradeCards].map((card) =>
      ({ ...card, tier: 2, audienceUnspecified: true })), otherGradeCards: [] };
  }
  return engine.compareReadingOrder(original, revised, grade, classNumber);
}

export function compareChangedSentences(original, revised, grade, classNumber) {
  if (rules(original, revised) === korean && grade !== 0) {
    return korean.compareChangedSentences(original, revised, grade, classNumber);
  }
  return { cards: compareReadingOrder(original, revised, grade, classNumber).defaultCards };
}
