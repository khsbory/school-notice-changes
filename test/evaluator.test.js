import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateDataset } from '../evaluator/score.js';
import { readExternalDataset } from '../evaluator/input.js';

const span = (text, start = 0) => ({ start, end: start + text.length, text });
const original = '3학년 2반 시간: 10:07';
const revised = '3학년 2반 시간: 11:21';
const evidence = { original: span(original), revised: span(revised) };
const answer = {
  field: 'time', severity: 1, before: { hour: 10, minute: 7 }, after: { hour: 11, minute: 21 },
  evidence, classes: [2],
};
const dataset = (answers = [answer]) => ({
  schema: 1, grades: [3], classes: [2, 3],
  cases: [{ id: 'orchard', original, revised, answersByGrade: { 3: answers } }],
});
const metric = (numerator, denominator) => ({
  numerator, denominator, rate: denominator ? numerator / denominator : null,
});

test('evaluates exact predictions for each selected class and retains pair rows', () => {
  const report = evaluateDataset(dataset());
  assert.deepEqual(report.metrics, {
    severity1NoChange: metric(0, 1), precision: metric(1, 1), automaticResolution: metric(1, 1),
  });
  assert.equal(report.pairs[0].id, 'orchard');
  assert.deepEqual(report.pairs[0].selections.map(({ status }) => status), ['changed', 'no-change']);
});

test('counts duplicates, wrong values, severity, target and exact evidence with one-to-one matching', () => {
  const { classes, ...prediction } = answer;
  const wrongValue = { ...prediction, after: { hour: 14, minute: 41 } };
  const wrongSeverity = { ...prediction, severity: 2 };
  const wrongSpan = { ...prediction, evidence: { ...evidence, original: span('시간: 10:07', original.indexOf('시간')) } };
  const compare = (a, b, grade, classNumber) => ({
    status: 'changed', needsReview: [],
    confirmed: classNumber === 2
      ? [wrongValue, wrongSeverity, wrongSpan, prediction, prediction]
      : [prediction],
  });
  const report = evaluateDataset(dataset(), compare);
  assert.deepEqual(report.metrics.precision, metric(1, 6));
  assert.deepEqual(report.metrics.automaticResolution, metric(1, 1));
  assert.equal(report.pairs[0].selections[0].unmatchedConfirmed, 4);
  assert.equal(report.pairs[0].selections[1].unmatchedConfirmed, 1);
  const wrongOnly = evaluateDataset(dataset(), () => ({
    status: 'changed', needsReview: [], confirmed: [wrongValue],
  }));
  assert.deepEqual(wrongOnly.metrics.precision, metric(0, 2));
  assert.deepEqual(wrongOnly.metrics.automaticResolution, metric(1, 1));
});

test('reports severe no-change and abstention separately with null rates where unmeasured', () => {
  const severity1 = evaluateDataset(dataset(), () => ({ status: 'no-change', confirmed: [], needsReview: [] }));
  assert.deepEqual(severity1.metrics.severity1NoChange, metric(1, 1));
  assert.deepEqual(severity1.metrics.precision, metric(0, 0));
  const abstained = evaluateDataset(dataset(), () => ({
    status: 'needs-review', confirmed: [],
    needsReview: [{ evidence: { original: [evidence.original], revised: [evidence.revised] } }],
  }));
  assert.deepEqual(abstained.metrics.automaticResolution, metric(0, 1));
  assert.deepEqual(abstained.metrics.severity1NoChange, metric(0, 1));
  assert.equal(abstained.pairs[0].selections[0].severity1UnderReview, 1);
  const empty = evaluateDataset(dataset([]), () => ({ status: 'no-change', confirmed: [], needsReview: [] }));
  assert.deepEqual(empty.metrics.automaticResolution, metric(0, 0));
  assert.deepEqual(empty.metrics.severity1NoChange, metric(0, 0));
});

test('validates annotation text at exact offsets instead of guessing a duplicate occurrence', () => {
  const value = dataset([{ ...answer, evidence: { ...evidence, original: span(original, 1) } }]);
  assert.throws(() => evaluateDataset(value), /evidence\.original/u);
  const missing = dataset();
  delete missing.cases[0].answersByGrade[3];
  assert.throws(() => evaluateDataset(missing), /answersByGrade/u);
});

test('ingests inline JSON through an explicit filename and has no implicit file discovery', () => {
  const calls = [];
  const read = (...args) => {
    calls.push(args);
    return JSON.stringify(dataset());
  };
  assert.throws(() => readExternalDataset(undefined, read), /explicit JSON/u);
  const input = readExternalDataset('./synthetic-eval.json', read);
  assert.deepEqual(calls, [['./synthetic-eval.json', 'utf8']]);
  assert.deepEqual(evaluateDataset(input).metrics.precision, metric(1, 1));
});

test('a missing year in a prediction is distinct from an explicitly yearless date', () => {
  const dates = {
    ...answer, field: 'date',
    before: { year: null, month: 11, day: 16 }, after: { year: null, month: 11, day: 24 },
  };
  const malformed = { ...dates, after: { month: 11, day: 24 } };
  const report = evaluateDataset(dataset([dates]), () => ({
    status: 'changed', needsReview: [], confirmed: [malformed],
  }));
  assert.deepEqual(report.metrics.precision, metric(0, 2));
});

test('a repeated sentence at a different offset cannot match the annotated occurrence', () => {
  const input = dataset([{ ...answer, evidence: { ...evidence, original: span(original, original.length + 1) } }]);
  input.cases[0].original = original + '\n' + original;
  const report = evaluateDataset(input, () => ({ status: 'changed', needsReview: [], confirmed: [answer] }));
  assert.deepEqual(report.metrics.precision, metric(0, 2));
  assert.deepEqual(report.metrics.automaticResolution, metric(0, 1));
});
