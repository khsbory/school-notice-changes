import { compareNotices } from '../src/engine.js';

const sideNames = ['original', 'revised'];
const severities = { audience: 1, date: 1, time: 1, place: 1, required: 2, optional: 3, wording: 4 };
const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function requireValid(condition, name) {
  if (!condition) throw new TypeError(`Invalid evaluation dataset at ${name}`);
}

function validList(list, predicate) {
  return Array.isArray(list) && list.length > 0 && new Set(list).size === list.length && list.every(predicate);
}

function validValue(field, value) {
  if (field === 'audience') return typeof value === 'boolean';
  if (field === 'time') return record(value) && integer(value.hour, 0, 23) && integer(value.minute, 0, 59);
  if (field === 'date') {
    if (!record(value) || !(value.year === null || integer(value.year, 1, 9999)) || !integer(value.month, 1, 12)) return false;
    const leap = value.year === null || (value.year % 4 === 0 && (value.year % 100 !== 0 || value.year % 400 === 0));
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return integer(value.day, 1, days[value.month - 1]);
  }
  return value === null ? field === 'required' || field === 'optional' : typeof value === 'string' && !!value.trim();
}

function validSpan(text, span) {
  return record(span) && integer(span.start, 0, text.length - 1) &&
    integer(span.end, span.start + 1, text.length) && span.text === text.slice(span.start, span.end);
}

function validateAnswer(pair, answer, classes, path) {
  requireValid(record(answer) && Object.hasOwn(severities, answer.field) &&
    answer.severity === severities[answer.field], path);
  const support = answer.supportingEvidence;
  requireValid(support === undefined || record(support), `${path}.supportingEvidence`);
  for (const [side, property] of [['original', 'before'], ['revised', 'after']]) {
    const value = answer[property];
    const span = answer.evidence?.[side];
    requireValid(validValue(answer.field, value), `${path}.${property}`);
    requireValid(span === null ? value === null : validSpan(pair[side], span), `${path}.evidence.${side}`);
    if (support) {
      requireValid(support[side] === null || (span !== null && validSpan(pair[side], support[side])),
        `${path}.supportingEvidence.${side}`);
    }
  }
  requireValid(JSON.stringify(valueKey(answer.field, answer.before)) !== JSON.stringify(valueKey(answer.field, answer.after)), path);
  requireValid(answer.classes === undefined || validList(answer.classes, (n) => classes.includes(n)), `${path}.classes`);
}

function validate(dataset) {
  requireValid(record(dataset) && dataset.schema === 1, 'schema');
  const { grades, classes, cases } = dataset;
  requireValid(validList(grades, (n) => integer(n, 1, 6)), 'grades');
  requireValid(validList(classes, (n) => integer(n, 1, Number.MAX_SAFE_INTEGER)), 'classes');
  requireValid(Array.isArray(cases), 'cases');
  const ids = new Set();
  for (const [index, pair] of cases.entries()) {
    const path = `cases[${index}]`;
    requireValid(record(pair) && typeof pair.id === 'string' && pair.id.trim().length > 0 && !ids.has(pair.id), path);
    ids.add(pair.id);
    for (const side of sideNames) requireValid(typeof pair[side] === 'string', `${path}.${side}`);
    requireValid(record(pair.answersByGrade) && Object.keys(pair.answersByGrade).length === grades.length, `${path}.answersByGrade`);
    for (const grade of grades) {
      const answers = pair.answersByGrade[grade];
      const key = `${path}.answersByGrade[${grade}]`;
      requireValid(Array.isArray(answers), key);
      const classSelectionsByAnswer = new Map();
      answers.forEach((answer, i) => {
        const answerPath = `${key}[${i}]`;
        validateAnswer(pair, answer, classes, answerPath);
        const identity = JSON.stringify(exactKey(answer));
        if (!classSelectionsByAnswer.has(identity)) classSelectionsByAnswer.set(identity, new Set());
        const seen = classSelectionsByAnswer.get(identity);
        for (const classNumber of answer.classes ?? classes) {
          requireValid(!seen.has(classNumber), `${answerPath} (duplicate truth for class ${classNumber})`);
          seen.add(classNumber);
        }
      });
    }
  }
}

function valueKey(field, value) {
  if (value === null) return null;
  if (field === 'time') return [value?.hour, value?.minute];
  if (field === 'date') return [value?.year, value?.month, value?.day];
  return value;
}

function evidenceKey(span) {
  return span === null ? null : span === undefined ? false : [span.start, span.end, span.text];
}

function slotKey({ field, evidence }) {
  return [field, ...sideNames.map((side) => evidenceKey(evidence?.[side]))];
}

function exactKey(answer) {
  const { field, severity, before, after } = answer;
  return validValue(field, before) && validValue(field, after)
    ? [...slotKey(answer), severity, valueKey(field, before), valueKey(field, after)] : null;
}

function supportKey(answer) {
  return JSON.stringify(sideNames.map((side) => evidenceKey(answer.supportingEvidence?.[side] ?? null)));
}

function match(predictions, answers, keyOf, usedPredictions, answerMatches) {
  const byKey = new Map();
  for (const prediction of predictions) {
    const key = JSON.stringify(keyOf(prediction));
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(prediction);
  }
  // Reserve matching context for annotations that require it before matching open slots.
  const ordered = [...answers.keys()].sort((a, b) =>
    Number(Boolean(answers[b].supportingEvidence)) - Number(Boolean(answers[a].supportingEvidence)));
  for (const i of ordered) {
    if (answerMatches.has(i)) continue;
    const answer = answers[i];
    const support = answer.supportingEvidence ? supportKey(answer) : null;
    const candidates = byKey.get(JSON.stringify(keyOf(answer))) ?? [];
    for (const candidate of candidates) {
      const identity = JSON.stringify(exactKey(candidate) ??
        [...slotKey(candidate), candidate.severity, candidate.before, candidate.after]);
      if (usedPredictions.has(identity) || (support !== null && supportKey(candidate) !== support)) continue;
      usedPredictions.add(identity);
      answerMatches.add(i);
      break;
    }
  }
}

const metric = (numerator, denominator) => ({ numerator, denominator, rate: denominator ? numerator / denominator : null });
const metricNames = ['severity1NoChange', 'precision', 'automaticResolution'];

function aggregate(rows) {
  return Object.fromEntries(metricNames.map((name) => [
    name,
    metric(
      rows.reduce((sum, row) => sum + row.metrics[name].numerator, 0),
      rows.reduce((sum, row) => sum + row.metrics[name].denominator, 0),
    ),
  ]));
}

function underReview(answer, cards) {
  return cards.some(({ evidence }) => sideNames.every((side) => {
    const span = answer.evidence[side];
    return span === null || evidence[side].some((candidate) => candidate.start < span.end && span.start < candidate.end);
  }));
}

function scoreSelection(pair, grade, classNumber, compare) {
  const answers = pair.answersByGrade[grade].filter((answer) => !answer.classes || answer.classes.includes(classNumber));
  const { confirmed, needsReview, status } = compare(pair.original, pair.revised, grade, classNumber);
  const usedPredictions = new Set();
  const answerMatches = new Set();
  match(confirmed, answers, exactKey, usedPredictions, answerMatches);
  const exactCount = answerMatches.size;
  const severe = answers.filter(({ severity }) => severity === 1);
  const severity1Unmatched = answers.filter(({ severity }, index) => severity === 1 && !answerMatches.has(index));
  const severity1UnderReview = severity1Unmatched.filter((answer) => underReview(answer, needsReview)).length;
  match(confirmed, answers, slotKey, usedPredictions, answerMatches);
  return {
    grade, classNumber, status, expected: answers.length, confirmed: confirmed.length, needsReview: needsReview.length,
    unmatchedConfirmed: confirmed.length - exactCount, severity1Unmatched: severity1Unmatched.length, severity1UnderReview,
    metrics: {
      severity1NoChange: metric(Number(severe.length > 0 && status === 'no-change'), Number(severe.length > 0)),
      precision: metric(exactCount, confirmed.length),
      automaticResolution: metric(answerMatches.size, answers.length),
    },
  };
}

export function evaluateDataset(dataset, compare = compareNotices) {
  validate(dataset);
  const pairs = dataset.cases.map((pair) => {
    const selections = dataset.grades.flatMap((grade) =>
      dataset.classes.map((classNumber) => scoreSelection(pair, grade, classNumber, compare)));
    return { id: pair.id, metrics: aggregate(selections), selections };
  });
  return { metrics: aggregate(pairs), pairs };
}
