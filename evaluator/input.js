import { readFileSync } from 'node:fs';

function readJson(path, read) {
  return JSON.parse(read(path, 'utf8').replace(/^\uFEFF/u, ''));
}

export function readExternalDataset(path, read = readFileSync) {
  if (typeof path !== 'string' || !path.trim() || path.startsWith('-')) {
    throw new TypeError('Provide an explicit JSON file path');
  }
  return readJson(path, read);
}

function loadEdition(rows) {
  const qaSpans = new Map();
  let start = 0;
  const lines = rows.map(({ id, text }) => {
    if (typeof id !== 'string' || typeof text !== 'string' || !text.length || qaSpans.has(id)) {
      throw new TypeError('Invalid development fixture row');
    }
    qaSpans.set(id, { start, end: start + text.length, text });
    start += text.length + 1;
    return text;
  });
  return { text: lines.join('\n'), qaSpans };
}

function resolveSpan({ qaSpans }, qaId) {
  if (qaId === null) return null;
  if (!qaSpans.has(qaId)) throw new TypeError(`Unknown development QA ID: ${qaId}`);
  return qaSpans.get(qaId);
}

function normalizeLabel(field, value) {
  if (value === null || field === 'place') return value;
  const label = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (field === 'audience') {
    if (label === '참여') return true;
    if (label === '참여 대상 아님') return false;
  } else if (field === 'time') {
    const match = /^(\d{2}):(\d{2})$/u.exec(label);
    if (match) return { hour: Number(match[1]), minute: Number(match[2]) };
  } else if (field === 'date') {
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/u.exec(label);
    if (iso) return { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) };
    const monthDay = /^(\d{1,2})월 (\d{1,2})일$/u.exec(label);
    if (monthDay) return { year: null, month: Number(monthDay[1]), day: Number(monthDay[2]) };
  } else {
    return label;
  }
  throw new TypeError(`Invalid development truth label for ${field}`);
}

export function readDevelopmentDataset() {
  const source = new URL('../fixtures/', import.meta.url);
  const truth = readJson(new URL('truth.json', source), readFileSync);
  if (truth.schema !== 1 || Object.keys(truth.cases).length !== 12) {
    throw new TypeError('Expected frozen development truth schema 1 and twelve pairs');
  }
  const cases = Array.from({ length: 12 }, (_, index) => {
    const id = `N${String(index + 1).padStart(2, '0')}`;
    const pair = readJson(new URL(`${id}.json`, source), readFileSync);
    const original = loadEdition(pair.original);
    const revised = loadEdition(pair.revised);
    const { changes, by_grade: byGrade } = truth.cases[id];
    const answers = new Map(Object.entries(changes).map(([changeId, change]) => [
      changeId,
      {
        ...change,
        before: normalizeLabel(change.field, change.before),
        after: normalizeLabel(change.field, change.after),
        evidence: {
          original: resolveSpan(original, change.evidence.original),
          revised: resolveSpan(revised, change.evidence.revised),
        },
      },
    ]));
    const answersByGrade = Object.fromEntries(Object.entries(byGrade).map(([grade, ids]) => [
      grade,
      ids.map((changeId) => {
        if (!answers.has(changeId)) throw new TypeError(`Unknown development truth change ID: ${changeId}`);
        return answers.get(changeId);
      }),
    ]));
    return { id, original: original.text, revised: revised.text, answersByGrade };
  });
  return { schema: truth.schema, grades: truth.grade_range, classes: truth.class_range, cases };
}

export function readPhase3Development() {
  return readJson(new URL('./dev-phase3.json', import.meta.url), readFileSync);
}

export function readPhase3Regressions() {
  const { cases, grades, classes } = readDevelopmentDataset();
  const pairs = cases.map((pair) => {
    const edition = {};
    const indexes = {};
    for (const side of ['original', 'revised']) {
      edition[side] = pair[side].split('\n');
      indexes[side] = new Map();
      let start = 0;
      edition[side].forEach((text, i) => {
        indexes[side].set(start, i);
        start += text.length + 1;
      });
    }
    const changes = new Map();
    for (const grade of grades) {
      for (const answer of pair.answersByGrade[grade]) {
        const kind = answer.field === 'audience' ? 'participation'
          : ['required', 'optional', 'wording'].includes(answer.field) ? 'other' : answer.field;
        const evidence = (side) => {
          const span = answer.evidence[side];
          if (span === null) return [];
          const index = indexes[side].get(span.start);
          if (edition[side][index] !== span.text) throw new TypeError('Expected a complete legacy fixture row');
          return [index];
        };
        const original_idx = evidence('original');
        const revised_idx = evidence('revised');
        const group = JSON.stringify([kind, original_idx, revised_idx]);
        if (!changes.has(group)) changes.set(group, { kind, original_idx, revised_idx, byGrade: new Map() });
        const { byGrade } = changes.get(group);
        if (!byGrade.has(grade)) byGrade.set(grade, new Set());
        for (const n of answer.classes ?? classes) byGrade.get(grade).add(n);
      }
    }
    return {
      id: pair.id, ...edition,
      changes: [...changes.values()].flatMap(({ byGrade, ...change }) => {
        const byClasses = new Map();
        for (const [grade, rooms] of byGrade) {
          const label = [...rooms].sort((a, b) => a - b).join(',');
          if (!byClasses.has(label)) byClasses.set(label, []);
          byClasses.get(label).push(grade);
        }
        return [...byClasses].map(([label, selectedGrades]) => ({
          ...change, note: 'N01–N12 sentence regression',
          audience: { grades: selectedGrades, classes: label === classes.join(',') ? 'all' : label.split(',').map(Number) },
        }));
      }),
    };
  });
  return { pairs };
}
