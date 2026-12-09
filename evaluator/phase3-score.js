import { compareChangedSentences, compareReadingOrder } from '../src/changed-sentences.js';

const sides = ['original', 'revised'];
const grades = [1, 2, 3, 4, 5, 6];
const criticalKinds = new Set(['participation', 'place', 'date', 'time']);
const kindSynonyms = new Map([
  ['audience', 'participation'], ['location', 'place'],
  ['required', 'other'], ['optional', 'other'], ['wording', 'other'],
]);
const metric = (numerator, denominator) => ({ numerator, denominator, rate: denominator ? numerator / denominator : null });

function requireValid(condition, path) {
  if (!condition) throw new TypeError('Invalid Phase 3 evaluation dataset at ' + path);
}

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const unique = (items) => new Set(items).size === items.length;
const classNumber = (n) => Number.isSafeInteger(n) && n > 0;
const numberedList = /(?<![\d.])(?:\d+\s*[·,、/‐‑‒–—−~～〜-]\s*)*\d+/u.source;
const numberedGroup = new RegExp(numberedList +
  /(?<room>\s*반(?:에게|에서|으로|부터|까지|입니다|이에요|예요|이나|[은는이가의만과와을를에로])?(?![\p{L}\p{N}]))?/u.source, 'gu');
// Truth probes enumerate written class numbers even when the engine cannot
// admit the surrounding text as an audience declaration.
const roomCase = /(?:(?:으로|로)부터|에게서|에게|한테서|한테|께서|께|에서|으로|로|에|이나|이랑|처럼|보다|마다|[이가의과와을를씩당])/u.source;
const roomEmphasis = /(?:[은는도]|만[은도]?)/u.source;
const roomParticle = [
  /에\s*한(?:해(?:서(?:는)?|선)?|하여(?:서(?:는)?)?)|입니다|이에요|예요/u.source,
  `(?:${roomCase}(?:부터|까지)?|부터|까지|만으로(?:부터)?)` +
    `(?:${roomEmphasis})?`,
  roomEmphasis,
].join('|');
const writtenClassGroup = new RegExp(numberedList + `(?<room>\\s*반(?:${roomParticle})?)(?![\\p{L}\\p{M}\\p{N}])`, 'gu');
const kindOf = (kind) => kindSynonyms.get(kind) ?? kind;
const spanKey = (side, start, end) => [side, start, end].join(':');

function validate(dataset) {
  requireValid(record(dataset) && Array.isArray(dataset.pairs), 'pairs');
  const ids = new Set();
  for (const [i, pair] of dataset.pairs.entries()) {
    const path = 'pairs[' + i + ']';
    requireValid(record(pair) && typeof pair.id === 'string' && pair.id.trim() && !ids.has(pair.id), path + '.id');
    ids.add(pair.id);
    for (const side of sides) {
      requireValid(Array.isArray(pair[side]) && pair[side].every((row) =>
        typeof row === 'string' && row.length > 0 && row.trim() === row && !/[\r\n]/u.test(row)), path + '.' + side);
    }
    requireValid(Array.isArray(pair.changes), path + '.changes');
    const annotations = new Map();
    for (const [j, change] of pair.changes.entries()) {
      const at = path + '.changes[' + j + ']';
      requireValid(record(change), at);
      for (const side of sides) {
        const indices = change[side + '_idx'];
        requireValid(Array.isArray(indices) && unique(indices) && indices.every((n) =>
          Number.isSafeInteger(n) && n >= 0 && n < pair[side].length), at + '.' + side + '_idx');
      }
      requireValid(change.original_idx.length || change.revised_idx.length, at + ' (both sides empty)');
      const kind = kindOf(change.kind);
      requireValid(criticalKinds.has(kind) || kind === 'other', at + '.kind');
      requireValid(typeof change.note === 'string', at + '.note');
      const audience = change.audience;
      requireValid(record(audience) && Array.isArray(audience.grades) && audience.grades.length &&
        unique(audience.grades) && audience.grades.every((n) => grades.includes(n)), at + '.audience.grades');
      const { classes } = audience;
      requireValid(classes === 'all' || (Array.isArray(classes) && classes.length &&
        unique(classes) && classes.every(classNumber)), at + '.audience.classes');
      if (change.bonus !== undefined) {
        const bonus = change.bonus;
        requireValid((kind === 'date' || kind === 'time') && record(bonus) &&
          change.original_idx.length === 1 && change.revised_idx.length === 1 &&
          typeof bonus.before === 'string' && bonus.before.trim() && typeof bonus.after === 'string' &&
          bonus.after.trim() && bonus.before !== bonus.after, at + '.bonus');
      }
      const signature = JSON.stringify([kind, ...sides.map((side) => [...change[side + '_idx']].sort((a, b) => a - b))]);
      const prior = annotations.get(signature) ?? [];
      requireValid(!prior.some((other) =>
        audience.grades.some((grade) => other.grades.includes(grade)) &&
        (classes === 'all' || other.classes === 'all' || classes.some((n) => other.classes.includes(n)))),
      at + ' (duplicate truth for an audience selection)');
      annotations.set(signature, [...prior, audience]);
    }
  }
}

function classesFor(pair, sourceGroups) {
  const named = new Set(pair.changes.flatMap(({ audience }) => audience.classes === 'all' ? [] : audience.classes));
  for (const side of sides) {
    for (const row of pair[side]) {
      for (const { 0: group, groups } of row.matchAll(sourceGroups)) {
        if (!groups.room) continue;
        for (const [digits] of group.matchAll(/\d+/gu)) {
          const value = Number(digits);
          if (classNumber(value)) named.add(value);
        }
      }
    }
  }
  let control = 1;
  while (named.has(control)) control++;
  const classes = new Set([1, 2, control, ...named]);
  return [...classes].sort((a, b) => a - b);
}

function project(rows, side, separator) {
  let start = 0;
  return rows.map((text, index) => {
    const end = start + text.length;
    const span = { side, start, end, text, index, key: spanKey(side, start, end) };
    start = end + separator.length;
    return span;
  });
}

function selection(input, records, annotations, grade, classNumber, compare) {
  const matchesAudience = ({ audience }) => audience.grades.includes(grade) &&
    (audience.classes === 'all' || audience.classes.includes(classNumber));
  const relevant = annotations.filter(matchesAudience);
  const required = new Set(relevant.flatMap(({ keys }) => keys));
  const knownChanges = new Set(annotations.flatMap(({ keys }) => keys));
  const unrelated = [...knownChanges].filter((key) => !required.has(key));
  const { cards } = compare(input.original, input.revised, grade, classNumber);
  const displayed = new Set();
  const unexpected = new Set();
  const leaked = new Set();
  let correctBonus = 0;
  let measuredBonus = 0;
  let unmeasuredBonus = 0;
  const matchedBonus = new Set();
  for (const card of cards) {
    const cardKeys = [];
    for (const side of sides) {
      for (const span of card[side]) {
        const { start, end, text } = span;
        const key = spanKey(side, start, end);
        const validRange = Number.isSafeInteger(start) && Number.isSafeInteger(end) &&
          0 <= start && start < end && end <= input[side].length && input[side].slice(start, end) === text;
        if (span.side === side && validRange && knownChanges.has(key)) {
          displayed.add(key);
          cardKeys.push(key);
          if (!required.has(key)) leaked.add(key);
        } else {
          unexpected.add(span.side === side ? key : key + ' (side=' + String(span.side) + ')');
          // Invalid evidence cannot count toward recall. An otherwise valid
          // wide or partial range can still expose an off-audience sentence.
          if (validRange) {
            for (const unrelatedKey of unrelated) {
              const row = records.get(unrelatedKey);
              if (row.side === side && row.start < end && start < row.end) leaked.add(unrelatedKey);
            }
          }
        }
      }
    }
    if (card.bonus !== undefined) {
      const applicable = annotations.filter(({ bonus, keys }) => bonus && keys.some((key) => cardKeys.includes(key)));
      if (!applicable.length) {
        unmeasuredBonus++;
      } else {
        measuredBonus++;
        const match = applicable.find((answer) => matchesAudience(answer) && !matchedBonus.has(answer) &&
          answer.keys.length === cardKeys.length && answer.keys.every((key) => cardKeys.includes(key)) &&
          card.original.length + card.revised.length === cardKeys.length &&
          card.bonus?.kind === answer.kind && card.bonus?.before === answer.bonus.before &&
          card.bonus?.after === answer.bonus.after);
        if (match) {
          correctBonus++;
          matchedBonus.add(match);
        }
      }
    }
  }
  const critical = relevant.filter(({ kind }) => criticalKinds.has(kind));
  const covered = (answer) => answer.keys.every((key) => displayed.has(key));
  const missed = critical.filter((answer) => !covered(answer));
  const recalled = [...required].filter((key) => displayed.has(key));
  const labelOf = (key) => {
    const { side, index } = records.get(key);
    return side + ':' + index;
  };
  return {
    grade, classNumber,
    changes: { annotated: annotations.length, relevant: relevant.length, covered: relevant.filter(covered).length },
    sentences: {
      relevant: required.size, recalled: recalled.length, irrelevant: unrelated.length,
      leaked: leaked.size, unexpected: unexpected.size,
    },
    details: {
      shown: [...displayed].map(labelOf).sort(),
      missing: [...required].filter((key) => !displayed.has(key)).map(labelOf).sort(),
      leaked: [...leaked].map(labelOf).sort(),
      missedCriticalChangeIndexes: missed.map(({ index }) => index),
      unexpectedSpans: [...unexpected].sort(),
    },
    bonus: { measured: measuredBonus, unmeasured: unmeasuredBonus },
    metrics: {
      criticalChangesMissed: metric(missed.length, critical.length),
      relevantSentenceRecall: metric(recalled.length, required.size),
      irrelevantSentenceRemoval: metric(unrelated.length - leaked.size, unrelated.length),
      bonusPrecision: metric(correctBonus, measuredBonus),
    },
  };
}

const sum = (rows, get) => rows.reduce((total, row) => total + get(row), 0);

function aggregate(rows) {
  const tally = (key, fields) => Object.fromEntries(fields.map((field) => [field, sum(rows, (row) => row[key][field])]));
  const coverage = {
    changes: tally('changes', ['annotated', 'relevant', 'covered']),
    sentences: tally('sentences', ['relevant', 'recalled', 'irrelevant', 'leaked', 'unexpected']),
    bonus: tally('bonus', ['measured', 'unmeasured']),
  };
  const metrics = Object.fromEntries(['criticalChangesMissed', 'relevantSentenceRecall', 'irrelevantSentenceRemoval', 'bonusPrecision']
    .map((name) => [name, metric(sum(rows, (row) => row.metrics[name].numerator), sum(rows, (row) => row.metrics[name].denominator))]));
  const passesRegisteredMetrics = metrics.criticalChangesMissed.rate === 0 &&
    metrics.relevantSentenceRecall.rate === 1 && metrics.irrelevantSentenceRemoval.rate !== null &&
    metrics.irrelevantSentenceRemoval.rate >= 0.9 && coverage.sentences.unexpected === 0;
  const passesMeasuredBonus = metrics.bonusPrecision.rate === null || coverage.bonus.unmeasured > 0
    ? null : metrics.bonusPrecision.rate === 1;
  return { ...coverage, metrics, passesRegisteredMetrics, passesMeasuredBonus };
}

function projectPairs(dataset, separator, sourceGroups) {
  requireValid(separator === ' ' || separator === '\n', 'separator');
  validate(dataset);
  return dataset.pairs.map((pair) => {
    const classes = classesFor(pair, sourceGroups);
    const input = Object.fromEntries(sides.map((side) => [side, pair[side].join(separator)]));
    const projected = Object.fromEntries(sides.map((side) => [side, project(pair[side], side, separator)]));
    const records = new Map(sides.flatMap((side) => projected[side].map((span) => [span.key, span])));
    const annotations = pair.changes.map((change, index) => ({
      ...change, index, kind: kindOf(change.kind),
      keys: sides.flatMap((side) => change[side + '_idx'].map((i) => projected[side][i].key)),
    }));
    return { id: pair.id, classes, input, records, annotations };
  });
}

export function evaluatePhase3(dataset, { separator = ' ', compare = compareChangedSentences } = {}) {
  const pairs = projectPairs(dataset, separator, numberedGroup).map(({ id, classes, input, records, annotations }) => {
    const selections = grades.flatMap((grade) => classes.map((n) =>
      selection(input, records, annotations, grade, n, compare)));
    return {
      id, classes,
      annotationCounts: {
        changes: annotations.length,
        criticalChanges: annotations.filter(({ kind }) => criticalKinds.has(kind)).length,
        changedSentences: new Set(annotations.flatMap(({ keys }) => keys)).size,
      },
      ...aggregate(selections), selections,
    };
  });
  return { layout: separator === ' ' ? 'single-space' : 'newline', grades, ...aggregate(pairs), pairs };
}

export function newlineSensitivity(dataset, plain) {
  const report = evaluatePhase3(dataset, { separator: '\n' });
  for (const [index, pair] of report.pairs.entries()) {
    pair.changedSelections = [];
    for (const [i, selection] of pair.selections.entries()) {
      const previous = plain.pairs[index].selections[i];
      if (JSON.stringify(previous) !== JSON.stringify(selection)) {
        pair.changedSelections.push({ grade: selection.grade, classNumber: selection.classNumber,
          plain: previous.details, newline: selection.details,
          plainMetrics: previous.metrics, newlineMetrics: selection.metrics });
      }
    }
  }
  report.changedPairs = report.pairs.filter(({ changedSelections }) => changedSelections.length).length;
  return report;
}

function readingSelection(input, records, annotations, grade, classNumber, compare) {
  const relevant = annotations.filter(({ audience }) => audience.grades.includes(grade) &&
    (audience.classes === 'all' || audience.classes.includes(classNumber)));
  const required = new Set(relevant.flatMap(({ keys }) => keys));
  const known = new Set(annotations.flatMap(({ keys }) => keys));
  const unrelated = [...known].filter((key) => !required.has(key)).map((key) => records.get(key));
  const { defaultCards, otherGradeCards } = compare(input.original, input.revised, grade, classNumber);
  const grounded = new Set();
  const displayed = new Set();
  const leaked = new Set();
  const unexpectedDefaultSpans = new Set();
  let firstRelated = false;
  for (const [cardIndex, card] of [...defaultCards, ...otherGradeCards].entries()) {
    const inDefault = cardIndex < defaultCards.length;
    for (const side of sides) for (const span of card[side]) {
      const { start, end, text } = span;
      const key = spanKey(side, start, end);
      const valid = span.side === side && Number.isSafeInteger(start) && Number.isSafeInteger(end) &&
        0 <= start && start < end && end <= input[side].length && input[side].slice(start, end) === text;
      if (valid && known.has(key)) {
        grounded.add(key);
        if (inDefault) {
          displayed.add(key);
          if (!required.has(key)) leaked.add(key);
          if (cardIndex === 0 && required.has(key)) firstRelated = true;
        }
      } else if (inDefault) {
        unexpectedDefaultSpans.add(span.side === side ? key : key + ' (side=' + String(span.side) + ')');
        // A correctly sourced partial or enclosing span can still expose
        // unrelated evidence, even though it cannot earn exact recall.
        if (valid) for (const row of unrelated) {
          if (row.side === side && row.start < end && start < row.end) leaked.add(row.key);
        }
      }
    }
  }
  const critical = relevant.filter(({ kind }) => criticalKinds.has(kind));
  const missedCriticalChangeIndexes = critical.filter(({ keys }) => keys.some((key) => !displayed.has(key)))
    .map(({ index }) => index);
  const ungrounded = annotations.flatMap(({ index, keys }) =>
    keys.filter((key) => !grounded.has(key)).map((key) => ({ index, key })));
  const labels = (keys) => keys.map((key) => {
    const { side, index } = records.get(key);
    return side + ':' + index;
  }).sort();
  const missing = [...required].filter((key) => !displayed.has(key));
  return {
    ungrounded,
    selection: {
      grade, classNumber,
      metrics: {
        G1: metric(missedCriticalChangeIndexes.length, critical.length),
        G2: metric(required.size - missing.length, required.size),
        G3: metric(leaked.size, 1),
        G4: metric(Number(firstRelated), Number(relevant.length > 0)),
      },
      defaultCardCount: defaultCards.length,
      missing: labels(missing),
      leaked: labels([...leaked]),
      missedCriticalChangeIndexes,
      unexpectedDefaultSpans: [...unexpectedDefaultSpans].sort(),
    },
  };
}

const thresholds = { G1: 0, G2: 1, G3: 0.5, G4: 0.9 };

function aggregateReadingOrder(rows) {
  const metrics = Object.fromEntries(Object.keys(thresholds).map((name) => [name,
    metric(sum(rows, (row) => row.metrics[name].numerator), sum(rows, (row) => row.metrics[name].denominator))]));
  const { G1, G2, G3, G4 } = metrics;
  const passesThresholds = G1.numerator === thresholds.G1 && G2.rate === thresholds.G2 &&
    G3.rate !== null && G3.rate <= thresholds.G3 && G4.rate !== null && G4.rate >= thresholds.G4;
  return { metrics, passesThresholds };
}

export function evaluateReadingOrder(dataset, { separator = ' ', compare = compareReadingOrder } = {}) {
  const pairs = projectPairs(dataset, separator, writtenClassGroup).map(({ id, classes, input, records, annotations }) => {
    const results = grades.flatMap((grade) => classes.map((room) =>
      readingSelection(input, records, annotations, grade, room, compare)));
    const missingByAnnotation = new Map();
    for (const { ungrounded } of results) for (const { index, key } of ungrounded) {
      if (!missingByAnnotation.has(index)) missingByAnnotation.set(index, new Set());
      const span = records.get(key);
      missingByAnnotation.get(index).add(span.side + ':' + span.index);
    }
    const ungroundedAnnotations = annotations.filter(({ index }) => missingByAnnotation.has(index))
      .map(({ index }) => ({ index, missing: [...missingByAnnotation.get(index)].sort() }));
    const selections = results.map(({ selection }) => selection);
    return { id, classes, ...aggregateReadingOrder(selections), ungroundedAnnotations, selections };
  });
  return {
    layout: separator === ' ' ? 'single-space' : 'newline',
    grades, thresholds, ...aggregateReadingOrder(pairs),
    ungroundedAnnotationCount: sum(pairs, (pair) => pair.ungroundedAnnotations.length),
    pairs,
  };
}
