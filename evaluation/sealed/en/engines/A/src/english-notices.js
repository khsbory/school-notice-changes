const all = 'all';
const ordinal = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 };
const gradeList = '(?:[1-6](?:\\s*(?:,\\s*(?:and\\s+)?|and\\s+|[-–—]\\s*)[1-6])*)';
const cohort = new RegExp('^(?:grades?\\s+(' + gradeList + ')|([1-6](?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth)[ -]+grad(?:e|ers)|K\\s*[-–—]\\s*([1-6])|kindergarten|all grades)(?=\\b)', 'i');
const classCue = /^(?:class|room)\s+([1-9]\d*)\b/i;
const audienceWords = /\b(?:grades?|graders|kindergarten|class|parents|staff|teachers|except|excluding)\b|^(?:room\s+\d+|(?:students|pupils)\s+in\s+room)/i;
const action = /^(?:must|should|may|can|will|are|is|have|has|need|meet|bring|submit|leave|arrive|receive|return|report|attend|wear|use|collect|start|finish|go|take|pay|please)\b/i;

function audience(text, heading = false) {
  let body = text.trim().replace(/^\[|\]$/g, '');
  const labeled = /^(?:audience|for|to)\s*:|^(?:for|to)\s+|^(?:students|pupils|families)\s+in\s+/i.test(body);
  body = body.replace(/^(?:audience|for|to)\s*:\s*/i, '').replace(/^(?:for|to)\s+/i, '').replace(/^(?:students|pupils|families)\s+in\s+/i, '');
  const match = cohort.exec(body);
  let rest = match ? body.slice(match[0].length).trimStart() : body;
  let room = null;
  const roomMatch = classCue.exec(rest);
  if (!match && !roomMatch) return null;
  if (roomMatch) {
    room = Number(roomMatch[1]);
    rest = rest.slice(roomMatch[0].length).trimStart();
  }
  const participant = /^(?:students|pupils|families|children|graders)\b/i.exec(rest);
  if (participant) rest = rest.slice(participant[0].length).trimStart();
  // Require a declaration or a subject. Grade words modifying places/events
  // and unrecognized qualifiers must stay in the visible general group.
  if (!(!rest || /^:/.test(rest) || action.test(rest) || (heading && /^\]?$/.test(rest)))) return null;
  if (/\b(?:except|excluding|other grades|and (?:staff|parents|teachers|students|families)|not eligible)\b/i.test(text) || /\b(?:grades?|graders|kindergarten|class|parents|staff|teachers)\b/i.test(rest.replace(/^:\s*/, ''))) return null;
  if (!heading && !rest && !labeled && !participant && !roomMatch) return null;
  if (!match) return { grades: null, room };
  if (/^all grades/i.test(match[0])) return all;
  let grades;
  if (match[1]) {
    grades = [...match[1].matchAll(/[1-6]/g)].map(([digit]) => Number(digit));
    if (/[-–—]/.test(match[1])) {
      if (grades.length !== 2 || grades[0] > grades[1]) return null;
      grades = Array.from({ length: grades[1] - grades[0] + 1 }, (_, i) => grades[0] + i);
    }
  } else if (match[2]) grades = [ordinal[match[2].toLowerCase()] ?? parseInt(match[2], 10)];
  else if (match[3]) grades = Array.from({ length: Number(match[3]) + 1 }, (_, i) => i);
  else grades = [0];
  return { grades, room };
}

function headingScope(text) {
  const body = text.trim().replace(/^\[|\]$/g, '').replace(/:$/, '').trim();
  if (!body) return undefined;
  const declaration = body.replace(/^(?:audience|for|to)\s*:\s*/i, '').replace(/^(?:for|to)\s+/i, '').replace(/^(?:students|pupils|families)\s+in\s+/i, '');
  const match = cohort.exec(declaration) ?? classCue.exec(declaration);
  if (match && !/[.!?]$/.test(body)) {
    const rest = declaration.slice(match[0].length).trim();
    if (!rest || /^(?:(?:class|room)\s+\d+|students|pupils|families|children)$/i.test(rest)) return audience(body, true);
  }
  if (/[:\]]$/.test(text) || /^(?:class|room)\s+\d+$/i.test(body) || /['’]s class$/i.test(body) ||
      /^(?:general|schoolwide|whole school|all families|staff|parents)\b[^.!?]*$/i.test(body)) return null;
  return undefined;
}

function withGradeContext(scope, inherited) {
  // Only an unambiguous inherited grade can complete a class-only declaration.
  if (scope?.grades === null && inherited?.grades?.length === 1 &&
      (inherited.room === null || inherited.room === scope.room)) {
    return { grades: inherited.grades, room: scope.room };
  }
  return scope;
}

function isConditional(text) {
  return /\b(?:if|unless|in case of|weather permitting)\b/i.test(text) ||
    /\bwhen\s+(?!and\b|or\b|to\b)[a-z]+(?:\s+[a-z]+|(?=,))/i.test(text) ||
    /\bonce\s+(?!(?:a|per|every|each|again|more|in|daily|weekly|monthly|yearly)\b)[a-z]+(?:\s+[a-z]+|(?=,))/i.test(text) ||
    /\b(?:when|once)\s+(?:ready|approved|completed|signed|finished|available|released|confirmed)\b/i.test(text);
}

function rows(text, side) {
  const result = [];
  let inherited = null;
  let offset = 0;
  // Protect abbreviations while retaining original offsets and punctuation.
  const abbreviation = /\b(?:a\.m|p\.m|Mr|Mrs|Ms|Dr|St|No|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\./gi;
  for (const line of text.split(/\r\n|\r|\n/)) {
    const lineStart = offset;
    offset += line.length + (text.slice(offset + line.length, offset + line.length + 2) === '\r\n' ? 2 : 1);
    if (!line.trim()) { inherited = null; continue; }
    const protectedLine = line.replace(abbreviation, (word, at) => {
      const tail = line.slice(at + word.length);
      if (/^[ap]\.m\.$/i.test(word) && /^\s+(?:Please|Students|Families|Parents|The|Bring|Return|Meet|We|All|Grade|Grades)\b/.test(tail)) {
        return word.slice(0, -1).replaceAll('.', '\u0000') + '.';
      }
      return word.replaceAll('.', '\u0000');
    });
    const heading = headingScope(line.trim());
    const inlineLabel = /^([^.!?]{1,80}):\s+/.exec(line.trim());
    if (heading !== undefined) inherited = withGradeContext(heading, inherited);
    else if (inlineLabel) inherited = withGradeContext(headingScope(inlineLabel[1] + ':') ?? null, inherited);
    let start = 0;
    const ends = [...protectedLine.matchAll(/[.!?]+(?=\s|$)/g)].map((match) => match.index + match[0].length);
    if (ends.at(-1) !== line.length) ends.push(line.length);
    for (const end of ends) {
      const raw = line.slice(start, end);
      const value = raw.trim();
      const at = lineStart + start + raw.indexOf(value);
      start = end;
      if (!value) continue;
      const explicit = withGradeContext(audience(value, heading !== undefined), inherited);
      const competingAudience = audienceWords.test(value) && !explicit;
      const scope = explicit ?? (competingAudience ? null : inherited);
      if (competingAudience || (explicit && inherited && JSON.stringify(explicit) !== JSON.stringify(inherited))) {
        inherited = null;
      }
      result.push({ side, id: side + ':' + result.length, start: at, end: at + value.length,
        text: value, scope, key: JSON.stringify([value.replace(/\s+/g, ' '), scope]),
        conditional: isConditional(value), highlights: [] });
    }
  }
  return result;
}

export function noticeInputError(text) {
  if (!text.trim() || text.length > 24000) return 'invalid-text';
  const segments = rows(text, 'original');
  if (segments.length > 400 || segments.some((row) => row.text.length > 1200)) return 'segment-limit';
}

function anchors(before, after) {
  const width = after.length + 1;
  const counts = new Uint16Array((before.length + 1) * width);
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      counts[i * width + j] = before[i].key === after[j].key
        ? 1 + counts[(i + 1) * width + j + 1]
        : Math.max(counts[(i + 1) * width + j], counts[i * width + j + 1]);
    }
  }
  const matches = [];
  let i = 0, j = 0;
  while (i < before.length && j < after.length) {
    if (before[i].key === after[j].key) matches.push([i++, j++]);
    else if (counts[(i + 1) * width + j] >= counts[i * width + j + 1]) i++;
    else j++;
  }
  return [...matches, [before.length, after.length]];
}

function evidence(row, counterpart) {
  const { scope, key, ...span } = row;
  const words = /\b(?:\d+(?::\d{2})?(?:\s*[ap]\.m\.)?|[a-z]+(?:[-’'][a-z]+)*)/gi;
  const unchanged = new Set((counterpart?.text.match(words) ?? []).map((word) => word.toLowerCase()));
  span.highlights = [...span.text.matchAll(words)].filter((match) => !unchanged.has(match[0].toLowerCase()))
    .map((match) => ({ start: span.start + match.index, end: span.start + match.index + match[0].length, text: match[0] }));
  return span;
}

export function compareReadingOrder(original, revised, grade, classNumber) {
  if (!Number.isInteger(grade) || grade < 0 || grade > 6 || !Number.isSafeInteger(classNumber) || classNumber < 1) {
    throw new RangeError('Expected grade K–6 and positive class number');
  }
  const before = rows(original, 'original');
  const after = rows(revised, 'revised');
  if ([original, revised].some((text) => text.length > 24000) ||
      [before, after].some((edition) => edition.length > 400 || edition.some((row) => row.text.length > 1200))) {
    throw new RangeError('Notice exceeds comparison limits');
  }
  const buckets = [[], [], [], [], []];
  function add(left, right) {
    const combined = [...left, ...right];
    const selected = (row) => row.scope?.grades?.includes(grade) &&
      (row.scope.room === null || row.scope.room === classNumber);
    const matching = combined.some(selected);
    const uncertain = combined.some((row) => !row.scope || row.scope.grades === null);
    const schoolwide = combined.some((row) => row.scope === all);
    const sameGrade = combined.some((row) => row.scope?.grades?.includes(grade));
    // One uncertain edition always keeps the changed sentence visible.
    const bucket = matching ? (combined.every((row) => selected(row) && row.scope.grades.length === 1) ? 0 : 1)
      : schoolwide ? 2 : uncertain || sameGrade || !left.length || !right.length ? 3 : 4;
    buckets[bucket].push({
      original: left.map((row, i) => evidence(row, right[i])),
      revised: right.map((row, i) => evidence(row, left[i])),
      conditional: combined.some((row) => row.conditional),
      tier: bucket < 2 ? 1 : bucket < 4 ? 2 : 3,
      audienceUnspecified: uncertain,
    });
  }
  let i = 0, j = 0;
  for (const [x, y] of anchors(before, after)) {
    const left = before.slice(i, x), right = after.slice(j, y);
    // Ambiguous unequal replacements stay grouped so no audience is lost.
    if (left.length === right.length) {
      left.forEach((row, n) => add([row], [right[n]]));
    } else if (left.length || right.length) add(left, right);
    i = x + 1; j = y + 1;
  }
  return { defaultCards: buckets.slice(0, 4).flat(), otherGradeCards: buckets[4] };
}
