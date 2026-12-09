import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateDataset } from '../evaluator/score.js';

const span = (text, start = 0) => ({ start, end: start + text.length, text });
const input = (original, revised, answers) => ({
  schema: 1, grades: [4], classes: [1, 2],
  cases: [{ id: 'synthetic', original, revised, answersByGrade: { 4: answers } }],
});
const comparison = (confirmed) => ({ status: 'changed', needsReview: [], confirmed });
const counts = ({ numerator, denominator }) => [numerator, denominator];

test('review 3: optional annotated scope evidence is exact in addition to the primary span', () => {
  const heading = ' [4학년 2반] ';
  const prefix = heading + '\n\n' + heading + '\n';
  const before = '집합 장소: 서고';
  const after = '집합 장소: 음악실';
  const original = prefix + before;
  const revised = prefix + after;
  const support = span(heading, heading.length + 2);
  const answer = {
    field: 'place', severity: 1, before: '서고', after: '음악실', classes: [2],
    evidence: { original: span(before, prefix.length), revised: span(after, prefix.length) },
    supportingEvidence: { original: support, revised: support },
  };
  const dataset = input(original, revised, [answer]);
  const score = (prediction) => evaluateDataset(dataset,
    (a, b, grade, classNumber) => comparison(classNumber === 2 ? [prediction] : [])).metrics;
  assert.deepEqual(counts(evaluateDataset(dataset).metrics.precision), [1, 1]);
  assert.deepEqual(counts(score(answer).precision), [1, 1]);
  const { supportingEvidence, ...withoutSupport } = answer;
  for (const prediction of [
    withoutSupport,
    { ...answer, supportingEvidence: { ...supportingEvidence, original: span(heading) } },
    { ...answer, supportingEvidence: { ...supportingEvidence, revised: span(heading.trim(), support.start + 1) } },
    { ...answer, evidence: { ...answer.evidence, original: span(original) } },
  ]) {
    assert.deepEqual(counts(score(prediction).precision), [0, 1]);
    assert.deepEqual(counts(score(prediction).automaticResolution), [0, 1]);
  }
  const badAnnotation = { ...answer, supportingEvidence: { ...supportingEvidence, original: { ...support, text: heading.trim() } } };
  assert.throws(() => evaluateDataset(input(original, revised, [badAnnotation])), /supportingEvidence\.original/u);
  assert.deepEqual(counts(evaluateDataset(input(original, revised, [withoutSupport])).metrics.precision), [1, 1]);
});

const original = '안내입니다.';
const revised = original + '\n필수 준비물: 손수건, 물통';
const item = (after) => ({
  field: 'required', severity: 2, before: null, after,
  evidence: { original: null, revised: span('필수 준비물: 손수건, 물통', original.length + 1) },
});
const first = item('손수건');
const second = item('물통');

test('review 5: repeating one correct item does not cover another item on its line', () => {
  const dataset = input(original, revised, [first, second]);
  const metricsFor = (predictions) => evaluateDataset(dataset,
    (a, b, grade, classNumber) => comparison(classNumber === 1 ? predictions : [])).pairs[0].selections[0].metrics;
  const duplicate = metricsFor([first, { ...first }]);
  assert.deepEqual(counts(duplicate.automaticResolution), [1, 2]);
  assert.deepEqual(counts(duplicate.precision), [1, 2]);
  const wrong = item('장갑');
  assert.deepEqual(counts(metricsFor([wrong, { ...wrong }]).automaticResolution), [1, 2]);
  assert.deepEqual(counts(metricsFor([wrong, first]).precision), [1, 2]);
  assert.deepEqual(counts(metricsFor([wrong, first]).automaticResolution), [2, 2]);
});

test('review 6: identical truth units in the same grade are rejected', () => {
  assert.throws(() => evaluateDataset(input(original, revised, [first, { ...first }])), /duplicate truth/u);
});

test('review 6: overlapping explicit and implicit class filters reject duplicate truth', () => {
  for (const answers of [
    [{ ...first, classes: [1, 2] }, { ...first, classes: [2] }],
    [first, { ...first, classes: [2] }],
  ]) {
    assert.throws(() => evaluateDataset(input(original, revised, answers)), /duplicate truth/u);
  }
});

test('review 6: disjoint classes and distinct item values on one line are valid', () => {
  const answers = [{ ...first, classes: [1] }, { ...first, classes: [2] }, second];
  const report = evaluateDataset(input(original, revised, answers));
  assert.deepEqual(counts(report.metrics.precision), [4, 4]);
  assert.deepEqual(counts(report.metrics.automaticResolution), [4, 4]);
});
