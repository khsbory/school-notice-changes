const grades = [1, 2, 3, 4, 5, 6];
const all = grades.map(() => '*');
const unknown = grades.map(() => '?');
// Unknown and unrestricted scopes have the same visibility for alignment.
// Keep the original scope on each row for inheritance and filtering.
const alignmentScopeKey = (scope) => (scope === unknown ? all : scope).join('/');
const normalize = (text) => text.normalize('NFC').trim().replace(/\s+/gu, ' ');

// Consume dates before punctuation, as in the legacy splitter. Horizontal
// whitespace here deliberately excludes newlines, which remain boundaries.
const dottedDate = String.raw`(?<![\d.])(?:\d{4}\.[^\S\r\n]*\d{1,2}\.[^\S\r\n]*\d{1,2}|\d{1,2}\.[^\S\r\n]+\d{1,2}|\d{1,2}\.\d{1,2}(?=\.))(?!\d)(?:\.(?=[^\S\r\n]*(?:오[전후]|\d{1,2}[:시]|[에은는이을과까부]|[가-힣]+(?:니다|세요|해요)[.!?])))?`;
const gradeRange = String.raw`[1-6](?:\s*학년)?\s*[-‐‑‒–—−~～〜]\s*[1-6]\s*학년`;
const gradeSingle = String.raw`(?:[1-6]\s*[·,]\s*)*[1-6]\s*학년`;
const classPart = String.raw`(?:[1-9]\d*\s*[·,]\s*)*[1-9]\d*\s*반`;
const connector = String.raw`\s*(?:[·,、/]|및|와|과|또는|혹은)\s*`;
const classTerm = `${classPart}(?:${connector}${classPart})*`;
const gradeTerm = `(?:${gradeRange}|${gradeSingle}|[저고]\\s*학년)`;
const entry = `(?:${gradeTerm}(?:\\s*${classTerm})?|${classTerm}|전교(?:생)?|전\\s*학년)`;
const declarationSource = `${entry}(?:${connector}${entry})*`;
const audienceLabel = /(?:참여\s*|참가\s*|신청\s*)?대상\s*[:：]\s*/u.source;
const labeledAudience = new RegExp('^' + audienceLabel, 'u');
const wordBoundary = /(?=$|[^\p{L}\p{N}])/u.source;
const subjectOrLimiter = /(?:\s*학생(?:들)?)?(?:[이가]|에\s*한(?:해(?:서(?:는)?|선)?|하여(?:서(?:는)?)?))/u.source;
const declaration = new RegExp(
  `^(?:${audienceLabel})?(?<decl>${declarationSource})(?:` +
  `(?<ending>${subjectOrLimiter})${wordBoundary}\\s*[,，]?|` +
  /(?=$|[^\p{L}\p{N}]|(?:학생|[은는의]|만)(?:$|\s)|대상(?:$|\s|[:：]))/u.source + ')', 'u');
const standaloneDeclaration = new RegExp(`^(?:${audienceLabel})?${declarationSource}\\s*[:：]?$`, 'u');
const participation = new RegExp(`(?<![\\p{L}\\p{N}])(?<decl>${declarationSource})(?:\\s*학생)?\\s*(?:만\\s*(?:참여|참가|신청|이용|입장|대상)|(?:이|가)?\\s*(?:참여|참가|신청)\\s*대상)`, 'u');
const entries = new RegExp(`(?<grade>${gradeTerm})(?:\\s*(?<room>${classTerm}))?|(?<roomOnly>${classTerm})|(?<all>전교(?:생)?|전\\s*학년)`, 'gu');
const ambiguous = /(?:학년|\d\s*반|(?:해당|일부|각|다른|우리)\s*(?:학생|학급|반)|제외|예외|이외|외에는|빼고|아니라|대상\s*(?:외|아님))/u;
const mixedAudience = /^(?:학생(?:들)?\s*)?(?:및|와|과|또는|혹은|[·,、/]|중|[-‐‑‒–—−~～〜])|(?:제외|예외|이외|외에는|빼고|아니라|대상\s*(?:외|아님))/u;
const continued = /^(?:(?:학생(?:들)?\s*)?(?:[은는의]|만|[:：]|대상\s*[:：]?)|학생(?:들)?(?=\s|$))\s*/u;
const participantNoun = /^학생(?:들)?(?:[은는이가]|만)?(?=$|\s)/u;
const scopeMarker = /^(?:[:：]|(?:[은는의]|만|대상)(?=$|\s|[:：]))/u;
const directParticle = /^(?:학생(?:들)?\s*)?(?:[은는의]|만)(?=\s)/u;
const incidentalObject = /^\s+(?:학생(?:들)?\s+)?[\p{L}]+(?:을|를|에게)(?=$|[^\p{L}\p{N}])/u;
const direction = /(?:[동서남북]쪽|실내|실외|바깥|중앙|작은|큰|제\d+)/u.source;
const locationNoun = /(?:[가-힣]{0,12}(?:교실|강당|체육관|도서관|운동장|현관|출입문|출입구|안내실|대기실|연습실|과학실|음악실|자료실|방송실|다목적실|보건실|회의실|작업실|준비실|상담실|상황실|미술실|전산실)|본관|별관|신관|후관|계단|복도|주차장|정문|후문|매점|연못|게시판|식당|로비|광장|공원)/u.source;
const spatialRelation = /(?:입구|앞|뒤|옆|끝|안|밖|근처|안쪽|바깥쪽|건너편|맞은편)/u.source;
const locativeEnding = `(?:에서|으로|에|로|까지|부터)(?:는|도|만)?${wordBoundary}`;
// A venue or a noun with a spatial relation can take a bare cohort as a modifier.
const venue = `(?:${direction}\\s+)?${locationNoun}`;
const venueList = `${venue}(?:\\s*[/／]\\s*${venue})*`;
const relativePlace = `(?:[가-힣]+\\s+)?${spatialRelation}`;
const incidentalPlace = new RegExp(
  `^\\s+(?:${relativePlace}${locativeEnding}|${venueList}(?:` +
  `\\s+${spatialRelation}(?:${locativeEnding}|${wordBoundary})|${locativeEnding}|(?=\\s*[.!?。！？]*$)))`, 'u');
const topicTransition = /^(?:한편|반면(?:에)?)(?:\s*[,，]\s*|\s+)/u;
const personCue = [
  /학생|학부[모형]|보호자|가정|가족|부모|자녀|어린이|아동|청소년|성인|교직원|교사|선생님|담임/u.source,
  /(?:희망|신청|참여|참가|참석|지원|응모|등록|이용|방문|관람|수강|선정|당첨|담당|관계|관련|인솔|동반|제출|대기|예약|불참|봉사|지도)자|졸업생|신입생|수강생|교육생|수험생/u.source,
  /동아리|모둠|단체|회원|구성원|대표|운영진|운영팀|(?:안내|지도|진행)원/u.source,
  /(?<![\p{L}\p{N}])분(?=$|[\s,.!?。！？들께은는이가을과도만의])/u.source,
].join('|');
const otherAudienceCue = new RegExp(personCue +
  /|사람|인원|대상자|친구|아이들|아버지|어머니|교장|교감|직원|주민|어른|외부인/u.source, 'u');
// A leading "per group" adjunct describes distribution within the audience.
const perGroup = /^모둠마다(?=\s)\s*/u;
// Match stems so that particles, plurals and compounds retain their cues.
// Try formal declarations first so clause parsing starts at the full lead.
const audienceCue = new RegExp([
  audienceLabel,
  `(?<!\\p{N})(?:${gradeRange}|${gradeSingle}|${classPart}|\\p{Nd}+\\s*(?:학년|반))`,
  /전\s*학년|[저중고]\s*학년|학년|학급|반별|(?:해당|일부|각|다른|우리|모든|전체)\s*반/u.source,
  /누구|아무(?:나|도)|모든|모두|전체|전부|전원|각자|각각|저마다|사람|인원|전교/u.source,
  /대상(?:자|[은는이가을를]|에(?:게|는)|별)|(?:참여|참가|신청|모집)\s*대상/u.source,
  personCue,
].join('|'), 'gu');
const clauseJoin = /(?:[,;，；]|(?:^|\s)(?:그리고|또한|또는|또|한편|반면(?:에)?|및)|[가-힣](?:고|며|지만|거나|는데|면서|므로|해서|하며|하고))/u.source;
const clauseBoundary = new RegExp(clauseJoin + '\\s*$', 'u');
const nextClause = new RegExp(clauseJoin + '(?=\\s+\\S|(?<=[,;，；])\\S)', 'gu');
const clauseParticle = /^(?:학생(?:들)?\s*)?(?:[은는]|만)(?=$|\s|[,，])/u;
const negatedSubject = /^(?:아니(?:라|면|고|며)|아닌(?=\s|$)|아닐(?=\s|$))/u;
const eventHead = /(?:체험|실습|활동|행사|교육|수업|훈련|연습|견학|답사|공연|전시|대회|경기|발표|토론|검사|시험|평가|모임|회의|탐방|캠프|축제)$/u;
const eventVerb = /^(?:(?:진행|실시|운영|참여|참가|시작)\s*)?(?:합니다|해요|하겠습니다|하세요)(?=$|[\s.!?。！？])/u;
const genericHead = /(?:안내|공지|알림|장소|시간|시각|날짜|일정|준비|제출|확인|준비물|내용|방법|사항|자료|대상|인원|그것|이것|해당)$/u;
const eventComplement = /(?<![가-힣\d])(?<head>[가-힣\d]+)(?<particle>[을를에])(?=\s|$)/gu;
const eventReference = /^(?:(?<anaphor>이|그|해당)\s+)?(?<phrase>[가-힣\d]+(?:\s+[가-힣\d]+){0,6}?)(?<attribute>\s+(?:장소|시간|시각|날짜|일정))?[은는이가](?=\s|[,.!?。！？]|$)/u;
const horizontalWhitespace = /[^\S\r\n]/u.source;
const headingMarker = /^(?:[■□●◆※·]|▶\uFE0F?|-(?!\d)|\d+\.(?!\d)|\d+\)|\(\d+\))[^\S\r\n]*/u;
const enclosedHeading = /^(?:\[([^[\]\r\n]+)\]|【([^【】\r\n]+)】|［([^［］\r\n]+)］|<([^<>\r\n]+)>)/u;
const title = /^(?:(?:[\p{L}\p{N}·,、/‐‑‒–—−~～〜-]+)[^\S\r\n]+){0,6}?(?:안내|대상|공지|알림|일정|계획)(?=$|[\s:：.!?。！？])/u;
const label = /^[\p{L}\p{N}][\p{L}\p{N} \t·-]{0,50}[:：]/u;
const headingDeclaration = new RegExp(declaration.source.replaceAll('\\s', horizontalWhitespace), 'u');
const labeledDeclaration = new RegExp('^' + (audienceLabel + declarationSource).replaceAll('\\s', horizontalWhitespace), 'u');
const joinedBody = /^[^\S\r\n]+(?:\d|[\p{L}\p{N}]+(?:에서|에게|으로|까지|부터|에는|에서는|니다|세요|해요|[은는이가에로])(?=$|[\s.!?。！？,]))/u;
const bodyWord = /[\p{L}\p{M}\p{N}]+/u.source;
const bodyTokenEnd = /(?=$|[\s,.!?，。！？])/u.source;
const bodyPhrase = `${horizontalWhitespace}+(?:${bodyWord}${horizontalWhitespace}+)*?${bodyWord}`;
const complementParticle = /(?:에서|에게서|한테서|에게|한테|께서|께|으로|로|에|까지|부터|보다|처럼)(?:[은는도만])?/u.source;
const objectLead = new RegExp(`^${bodyPhrase}[을를]${bodyTokenEnd}`, 'u');
const caseMarkedLead = new RegExp(`^${bodyPhrase}(?:${complementParticle}|[은는이가])${bodyTokenEnd}`, 'u');
const numberedProse = /^(?:\d|[\p{L}\p{N}]+(?:에서|에게|으로|까지|부터|에는|에서는|니다|세요|해요|[은는이가에로을를])(?=$|[\s.!?。！？,]))/u;
const headingLocation = new RegExp(String.raw`^\s+(?:${venueList})(?=$|\s|의)`, 'u');
const titlePredicate = /(?:안내|알림|실시|운영)(?:합니다|해요|하겠습니다|드립니다|해[^\S\r\n]+드립니다|됩니다|돼요|될[^\S\r\n]+예정입니다|[^\S\r\n]+예정입니다|입니다|이에요|예요)?/u.source;
const titleEnd = /[^\S\r\n]*(?:[:：]|[.!?。！？]+|(?=[\r\n]|$))/u.source;
const openingTitle = new RegExp(`^(?<event>(?:[가-힣\\p{Script=Latin}\\d]+[^\\S\\r\\n]+){1,7}?)${titlePredicate}${titleEnd}`, 'u');
const announcementProse = new RegExp(`^(?<event>[^\\r\\n.!?。！？]*?)[^\\S\\r\\n]+${titlePredicate}${titleEnd}`, 'u');
const proseInTitle = /(?:[을를]|에서|에게|께서|부터|까지|하는|되는|위한|관련한|습니다|하세요)(?=$|\s)|(?:^|\s)(?:학생(?:들|회)?|교사|담당자|보호자|학부모|운영진)(?:[은는이가])?(?=$|\s)/u;
const boundaries = new RegExp([
  /(?<inline>(?:https?:\/\/|www\.)[A-Za-z0-9._~:/?#@%&=+,-]*[A-Za-z0-9_~/#%=+-]|(?<=[A-Za-z0-9])\.(?=[A-Za-z0-9]))/u.source,
  '(?<date>' + dottedDate + ')',
  '(?<enclosed>' + enclosedHeading.source.slice(1) + ')',
  /\r\n|[\r\n]|[。！？!?]+|\.+/u.source,
].join('|'), 'gu');

function followsNamedHeading(tail, named, marker, direct) {
  if (joinedBody.test(tail)) return true;
  const audienceTitle = named.endsWith('대상');
  if (!marker && !audienceTitle) return false;

  if (caseMarkedLead.test(tail)) return true;
  // An announcement can modify the following object. For a marked audience
  // announcement, an object by itself leaves the boundary ambiguous.
  return (audienceTitle || !direct) && objectLead.test(tail);
}

function headingAtStart(text, marker) {
  const enclosed = enclosedHeading.exec(text);
  if (enclosed && !/^(?:을|를|은|는|이|가|의|에서|에게|에|로)(?=\s)/u.test(text.slice(enclosed[0].length))) {
    return { length: enclosed[0].length, content: enclosed.slice(1).find(Boolean).trim() };
  }
  if (labeledAudience.test(text)) {
    const labeled = labeledDeclaration.exec(text)?.[0];
    const tail = labeled ? text.slice(labeled.length) : '';
    if (labeled && headingDeclaration.exec(text)?.[0] === labeled &&
        /^[^\S\r\n]+\S/u.test(tail) && !mixedAudience.test(tail.trimStart()) &&
        !directParticle.test(tail.trimStart())) {
      return { length: labeled.length, content: labeled.trim() };
    }
    return {};
  }
  const direct = headingDeclaration.exec(text);
  const directTail = direct ? text.slice(direct[0].length) : '';
  if (direct && (direct.groups.ending || directParticle.test(directTail.trimStart()))) return { sentence: true };
  const named = title.exec(text)?.[0];
  if (named) {
    const inlineMarker = /[^\S\r\n][·-](?=[^\S\r\n])/u.exec(named);
    if (inlineMarker && inlineMarker.index >= (direct?.[0].length ?? 0)) return { sentence: true };
    const tail = text.slice(named.length);
    const delimiter = /^[^\S\r\n]*(?:[:：]|[.!?。！？]+(?=\s|$))/u.exec(tail)?.[0] ?? '';
    const following = tail.trimStart();
    if (delimiter || /^[^\S\r\n]*(?:[\r\n]|$)/u.test(tail) || followsNamedHeading(tail, named, marker, direct) ||
        (following !== tail && (headingMarker.test(following) || enclosedHeading.test(following)))) {
      return { length: named.length + delimiter.length, content: (named + delimiter).trim() };
    }
    return { uncertain: Boolean(marker || ambiguous.test(named)) };
  }
  const field = label.exec(text)?.[0];
  if (marker && field && !/^\d+[:：]\d/u.test(text)) return { length: field.length, content: field.trim() };
  if (marker && direct && joinedBody.test(directTail) && !mixedAudience.test(directTail.trimStart()) &&
      !incidentalPlace.test(directTail)) {
    return { length: direct[0].length, content: direct[0] };
  }
  return {};
}

function documentHeadingAtStart(text) {
  const audience = headingDeclaration.exec(text);
  if (!audience || audience.groups.ending || labeledAudience.test(text) ||
      !/^[1-6]/u.test(audience.groups.decl) || !audience.groups.decl.includes('학년')) return null;
  const rest = text.slice(audience[0].length);
  if (!/^[^\S\r\n]+[^\s]/u.test(rest)) return null;
  const match = openingTitle.exec(rest.trimStart());
  if (!match) return null;
  // A single object particle can attach to the title's event phrase. Other
  // grammatical roles within the phrase are evidence of ordinary prose.
  const event = match.groups.event.trim().replace(/(?<=[가-힣])[을를]$/u, '');
  if (headingLocation.test(rest) || proseInTitle.test(event) || ambiguous.test(event) ||
      event.split(/\s+/u).some(hasSubjectOrTopicParticle)) return { sentence: true, uncertain: true };
  const length = text.length - rest.trimStart().length + match[0].length;
  return { length, content: text.slice(0, length).trim(), documentHeading: true, event };
}

function hasSubjectOrTopicParticle(word) {
  if (!/[가-힣]{2,}[은는이가]$/u.test(word)) return false;
  const hasFinalConsonant = (word.charCodeAt(word.length - 2) - 0xAC00) % 28 !== 0;
  return hasFinalConsonant === /[은이]$/u.test(word);
}

function hasUnscopedClause(text) {
  // Within each coordinated clause, a topic can follow a detached adjunct.
  // A separate subject leaves written scope uncertain unless the clause
  // opens with its own audience declaration.
  return text.split(nextClause).slice(1).some((part) => {
    const clause = part.trim();
    return !declaration.test(clause) &&
      (clause.match(/[가-힣]+(?=$|[\s,.!?，；。！？])/gu) ?? []).some(hasSubjectOrTopicParticle);
  });
}

function markedTitleStyle(row) {
  if (!row.heading || row.uncertain) return;
  const marker = headingMarker.exec(row.text)?.[0].trim().replace(/\uFE0F$/u, '');
  const style = marker ?? (enclosedHeading.test(row.text) ? row.text[0] : '');
  if (style && !/^[\d(]/u.test(style) && documentHeadingAtStart(row.content)?.documentHeading) return style;
}

function segment(input, side) {
  const rows = [];
  const sentenceBoundaries = new RegExp(boundaries);
  let start = 0;
  let paragraphBreak = false;
  let lineStart = true;
  function add(offset, end, contentStart, heading, uncertain = false, documentHeading = false) {
    const text = input.slice(offset, end).trimEnd();
    if (!text) return false;
    rows.push({
      side, id: `${side}:${rows.length}`, start: offset, end: offset + text.length, text,
      content: heading ?? input.slice(contentStart, offset + text.length).trim(),
      heading: heading !== undefined, uncertain, paragraphBreak, lineStart, documentHeading,
    });
    lineStart = false;
    paragraphBreak = false;
    return true;
  }
  while (start < input.length) {
    const offset = start + /^[^\S\r\n]*/u.exec(input.slice(start))[0].length;
    const marker = headingMarker.exec(input.slice(offset))?.[0] ?? '';
    const contentStart = offset + marker.length;
    const rest = input.slice(contentStart);
    const opening = rows.length === 0 && !/^[\d(]/u.test(marker) ? documentHeadingAtStart(rest) : null;
    const prefix = opening && (!marker || opening.documentHeading)
      ? { ...opening, documentHeading: !marker && opening.documentHeading }
      : headingAtStart(rest, marker);
    if (prefix.length) {
      const end = contentStart + prefix.length;
      add(offset, end, contentStart, prefix.content, false, prefix.documentHeading);
      start = end;
      continue;
    }
    sentenceBoundaries.lastIndex = contentStart;
    let boundary;
    while ((boundary = sentenceBoundaries.exec(input))) {
      if (boundary.groups.date || boundary.groups.inline || boundary.groups.enclosed) continue;
      if (/^(?:\d+|[가나다라마바사아자차카타파하]|[A-Za-z])\.$/u.test(input.slice(contentStart, sentenceBoundaries.lastIndex))) continue;
      break;
    }
    const newline = boundary && /^[\r\n]/u.test(boundary[0]);
    const end = boundary ? (newline ? boundary.index : sentenceBoundaries.lastIndex) : input.length;
    const content = input.slice(contentStart, end).trim();
    const standalone = (!boundary || newline) && (standaloneDeclaration.test(content) ||
      (labeledAudience.test(content) && !declaration.test(content)) || label.exec(content)?.[0] === content);
    // A marked fragment without a clear split still ends the previous section.
    // Numbered prose retains the current section, including its raw list marker.
    const uncertain = prefix.uncertain || Boolean(marker && !standalone && !prefix.sentence &&
      (/^[■□●◆▶※·-]/u.test(marker) || !numberedProse.test(content)));
    if (!add(offset, end, contentStart, standalone || (uncertain && !prefix.sentence) ? content : undefined, uncertain) &&
        newline && lineStart) paragraphBreak = true;
    if (newline) lineStart = true;
    start = boundary ? sentenceBoundaries.lastIndex : end;
  }
  // Matching marked notice titles in the same heading style are evidence of
  // parallel sections. Bare cohorts and numbered subsections use their own scope.
  const firstStyle = rows.length && markedTitleStyle(rows[0]);
  if (firstStyle && !rows.slice(1).some((row) => markedTitleStyle(row) === firstStyle)) {
    rows[0].documentHeading = true;
  }
  return rows;
}

function numbers(text) {
  return [...text.matchAll(/\d+/gu)].map(([number]) => Number(number));
}

function parseAudience(text) {
  const matches = [...text.matchAll(entries)];
  if (matches.some(({ groups }) => groups.all)) {
    return matches.length === 1 ? { scope: all, written: all } : { scope: unknown };
  }
  if (matches.some(({ groups }) => groups.roomOnly)) return { scope: unknown };
  const roomsByGrade = grades.map(() => new Set());
  const namedClasses = [];
  let numericGrades = matches.length > 0;
  for (const { groups } of matches) {
    const { grade, room } = groups;
    let selected = numbers(grade);
    if (!selected.length) numericGrades = false;
    if (grade?.startsWith('저')) selected = [1, 2, 3];
    if (grade?.startsWith('고')) selected = [4, 5, 6];
    if (grade && new RegExp(`^${gradeRange}$`, 'u').test(grade)) {
      const [first, last] = selected;
      if (first > last) return { scope: unknown };
      selected = grades.slice(first - 1, last);
    }
    const rooms = room ? numbers(room) : ['*'];
    if (rooms.some((value) => value !== '*' && !Number.isSafeInteger(value))) return { scope: unknown };
    if (room) namedClasses.push(...rooms);
    for (const n of selected) {
      for (const value of rooms) roomsByGrade[n - 1].add(value);
    }
  }
  const scope = roomsByGrade.map((rooms) => rooms.has('*') ? '*' : [...rooms].sort((a, b) => a - b).join(','));
  return { scope, written: numericGrades ? scope : undefined, namedClasses };
}

function unionAudiences(left, right) {
  if (left === unknown || right === unknown) return unknown;
  return left.map((rooms, index) => {
    const other = right[index];
    if (rooms === '*' || other === '*') return '*';
    const classes = new Set([...(rooms ? numbers(rooms) : []), ...(other ? numbers(other) : [])]);
    return [...classes].sort((a, b) => a - b).join(',');
  });
}

function audienceClauses(rest, first) {
  let { scope, written, namedClasses = [] } = first;
  let schoolwideClause = false;
  let end = 0;
  let body = '';
  for (const { index } of rest.matchAll(audienceCue)) {
    // The first parse of a declaration can consume coordinated grades and
    // classes. Only scan mentions outside that declaration for new clauses.
    if (index < end) continue;
    const before = rest.slice(end, index);
    const clause = rest.slice(index);
    const match = declaration.exec(clause);
    const tail = match ? clause.slice(match[0].length).trimStart() : '';
    const explicit = match && (match.groups.ending || clauseParticle.test(tail) || labeledAudience.test(clause) ||
      /^대상(?=$|[\s:：])/u.test(tail));
    const boundary = Boolean(before.trim()) && clauseBoundary.test(before);
    if (!boundary || !explicit || mixedAudience.test(tail) ||
        (match.groups.ending && negatedSubject.test(tail))) {
      return { scope: unknown, body: rest, multiple: true };
    }
    const parsed = parseAudience(match.groups.decl);
    schoolwideClause ||= parsed.written === all;
    if (parsed.namedClasses) namedClasses = [...namedClasses, ...parsed.namedClasses];
    scope = unionAudiences(scope, parsed.scope);
    if (!written || !parsed.written) written = undefined;
    else written = written === all || parsed.written === all ? all : scope;
    const content = match.groups.ending ? tail : tail.replace(continued, '').trimStart();
    body += before;
    end = rest.length - content.length;
  }
  return { scope, written, namedClasses, schoolwideClause, body: body + rest.slice(end), multiple: end !== 0 };
}

function eventAntecedent(body) {
  const candidates = [];
  for (const match of body.matchAll(eventComplement)) {
    const { head, particle } = match.groups;
    const after = body.slice(match.index + match[0].length).trimStart();
    const governingVerb = particle === '에' ? /^(?:참여|참가)\s*(?:합니다|해요|하세요|하겠습니다)(?=$|[\s.!?。！？])/u.test(after)
      : eventVerb.test(after) || (eventHead.test(head) && /^(?:갑니다|가요|받습니다|받아요)(?=$|[\s.!?。！？])/u.test(after));
    if (!genericHead.test(head) && governingVerb) {
      const modifiers = /(?:[가-힣\d]+\s+){0,6}$/u.exec(body.slice(0, match.index))[0].trim();
      const words = modifiers ? [...modifiers.split(/\s+/u), head] : [head];
      candidates.push({ words, head });
    }
  }
  return candidates.length === 1 ? candidates[0] : null;
}

function refersToEvent(text, event) {
  const match = eventReference.exec(text);
  if (!match) return false;
  const { phrase, anaphor, attribute } = match.groups;
  const words = (attribute ? phrase.replace(/의$/u, '') : phrase).split(/\s+/u);
  const tail = text.slice(match[0].length).trimStart();
  if (words.at(-1) !== event.head || words.length > event.words.length ||
      !words.every((word, i) => word === event.words.at(i - words.length))) return false;
  // Another overt subject can introduce a different instruction in the
  // same sentence. Keep that sentence with the surrounding audience.
  if (tail.split(/[\s,;，；]+/u).some(hasSubjectOrTopicParticle)) return false;
  return Boolean(anaphor || phrase.length > 1);
}

function changesDocumentTopic(text, documentEvent) {
  const transition = topicTransition.exec(text);
  const topic = transition ? eventReference.exec(text.slice(transition[0].length))?.groups.phrase
    : openingTitle.exec(text)?.groups.event.trim().replace(/(?<=[가-힣])[을를]$/u, '');
  if (!topic || !eventHead.test(topic) || proseInTitle.test(topic)) return false;
  const current = normalize(documentEvent);
  const next = normalize(topic);
  return current !== next && !current.endsWith(' ' + next) && !next.endsWith(' ' + current);
}

function scopedRows(input, side, readingOrder) {
  let section = 0;
  let sectionLabel = '';
  let headingScope = all;
  let inHeading = false;
  let inDocumentScope = false;
  let documentEvent;
  let titleAudience;
  let paragraphScope;
  let previousEvent;
  return segment(input, side).map((row, index) => {
    if (row.paragraphBreak) {
      paragraphScope = undefined;
    }
    const transition = inDocumentScope && !row.heading ? topicTransition.exec(row.content)?.[0] ?? '' : '';
    const text = row.content.slice(transition.length);
    const prefix = declaration.exec(text);
    const tail = prefix ? text.slice(prefix[0].length) : '';
    const suffixOfPrefix = tail.trimStart();
    const bare = prefix && !prefix.groups.ending && !row.heading && !labeledAudience.test(text) &&
      !mixedAudience.test(suffixOfPrefix) && !scopeMarker.test(suffixOfPrefix);
    const incidental = bare && (incidentalObject.test(tail) ||
      (!participantNoun.test(suffixOfPrefix) && incidentalPlace.test(tail)));
    const match = (incidental ? null : prefix) ?? (row.heading ? null : participation.exec(text));
    const remainder = match ? text.slice(match.index + match[0].length) : '';
    const suffix = remainder.trimStart();
    const rest = match ? (match.groups.ending ? suffix : suffix.replace(continued, '').trim()) : text;
    const mixed = match && (mixedAudience.test(suffix) || declaration.test(rest) || participation.test(rest) ||
      (match.groups.ending && negatedSubject.test(suffix)) ||
      (row.heading && ambiguous.test(rest)));
    const openingAnnouncement = index === 0 && !row.heading && match?.index === 0 &&
      !labeledAudience.test(text) && !/^만(?:$|\s)/u.test(suffix) && !/에\s*한/u.test(match.groups.ending ?? '') &&
      announcementProse.exec(rest);
    const openingActor = openingAnnouncement && (/[이가]$/u.test(match.groups.ending ?? '') ||
      proseInTitle.test(openingAnnouncement.groups.event) ||
      openingAnnouncement.groups.event.split(/\s+/u).some(hasSubjectOrTopicParticle));
    const beforeMatch = match ? text.slice(0, match.index) : '';
    const declared = match && !(mixed || openingActor || row.uncertain || beforeMatch.search(audienceCue) !== -1)
      ? parseAudience(match.groups.decl) : { scope: unknown };
    const clauses = match && !row.heading ? audienceClauses(rest, declared) : null;
    // A body can borrow scope only when it has no audience wording. Direct
    // declarations account for their own cues, including any exact clauses.
    const interruptsAudience = clauses ? clauses.scope === unknown : text.search(audienceCue) !== -1;
    const documentTopicChanged = inDocumentScope && !row.heading && !interruptsAudience && !match &&
      changesDocumentTopic(row.content, documentEvent);
    const paragraphDeclaration = match?.index === 0 && clauses && !interruptsAudience && !clauses.multiple && !transition &&
      (!inHeading || inDocumentScope || !headingScope) && row.lineStart && /^\s*[:：]/u.test(remainder);
    const body = normalize(transition + beforeMatch + (clauses?.body ?? rest));
    let scope;
    let writtenAudience;
    let explicitSchoolwide = false;
    if (row.heading) {
      section++;
      sectionLabel = row.uncertain ? null : body;
      inHeading = true;
      inDocumentScope = row.documentHeading;
      documentEvent = inDocumentScope ? documentHeadingAtStart(text).event : undefined;
      paragraphScope = undefined;
      // A terminal 대상 label is part of the heading's direct declaration.
      const headingBody = rest.replace(/(?:^|\s)대상\s*[:：.!?。！？]*$/u, '');
      headingScope = row.uncertain || (match && (headingLocation.test(remainder) || headingBody.search(audienceCue) !== -1)) ? unknown
        : match ? declared.scope
        : labeledAudience.test(text) || ambiguous.test(text) ? unknown : all;
      scope = headingScope;
      writtenAudience = match && scope !== unknown &&
        (!directParticle.test(suffix) || clauseParticle.test(suffix)) ? declared.written : undefined;
      explicitSchoolwide = writtenAudience === all &&
        (standaloneDeclaration.test(text) || match.groups.ending || clauseParticle.test(suffix) ||
         labeledAudience.test(text) || /^대상(?=$|[\s:：])/u.test(suffix));
    } else if (interruptsAudience) {
      scope = unknown;
      if (inHeading) headingScope = undefined;
      paragraphScope = undefined;
    } else if (match) {
      scope = clauses.scope;
      // Bare grade modifiers and possessives may influence legacy scope.
      // For disclosure, require a declaration, audience particle, or heading.
      const explicitDeclaration = paragraphDeclaration || match.groups.ending || clauseParticle.test(suffix) ||
          labeledAudience.test(text) || (scopeMarker.test(suffix) && !directParticle.test(suffix)) ||
          (match !== prefix && !clauseBoundary.test(beforeMatch) && !hasUnscopedClause(beforeMatch));
      if (clauses.written === all || explicitDeclaration) {
        writtenAudience = clauses.written;
      }
      // Legacy written scope also accepts bare schoolwide modifiers. Use
      // a marked declaration or a bounded schoolwide clause for priority.
      explicitSchoolwide = writtenAudience === all &&
        (clauses.schoolwideClause || (declared.written === all && explicitDeclaration));
      if (paragraphDeclaration) {
        section++;
        paragraphScope = scope;
      } else if ((inDocumentScope || (inHeading && !headingScope)) && !clauses.multiple &&
          (scope === all || match.groups.ending || clauseParticle.test(suffix) || labeledAudience.test(text))) {
        paragraphScope = undefined;
        headingScope = scope;
      }
    } else {
      scope = paragraphScope ?? headingScope ?? unknown;
      if (!inHeading && !paragraphScope && !row.paragraphBreak && previousEvent &&
          refersToEvent(text, previousEvent.event)) scope = previousEvent.scope;
    }
    if (!row.heading && !interruptsAudience && inDocumentScope && (clauses?.multiple || documentTopicChanged)) {
      if (!match) scope = unknown;
      paragraphScope = undefined;
      headingScope = unknown;
    }
    // A separately introduced subject leaves the audience of the whole
    // occurrence unresolved when the written declaration does not cover it.
    if (!row.heading && writtenAudience && hasUnscopedClause(rest)) {
      writtenAudience = undefined;
    }
    // Track written numeric titles separately from legacy scope, which can
    // resume after a direct declaration or be inferred from event prose.
    let inheritedAudience;
    if (readingOrder && row.heading) {
      titleAudience = writtenAudience && writtenAudience !== all ? declared : undefined;
    } else if (titleAudience) {
      const bodyWithoutAdjunct = text.replace(perGroup, '');
      const recipientCue = text === bodyWithoutAdjunct ? interruptsAudience : bodyWithoutAdjunct.search(audienceCue) !== -1;
      if (match || row.uncertain || documentTopicChanged || recipientCue ||
          otherAudienceCue.test(bodyWithoutAdjunct) || hasUnscopedClause(text)) {
        titleAudience = undefined;
      } else {
        inheritedAudience = titleAudience;
      }
    }
    const inlineAudience = Boolean(match && !row.heading && !paragraphDeclaration);
    const event = inlineAudience && !inHeading && !paragraphScope && !clauses.multiple &&
      scope !== unknown && scope !== all && eventAntecedent(body);
    previousEvent = event ? { event, scope } : undefined;
    return { ...row, section, sectionLabel, scope, body, inlineAudience, writtenAudience, inheritedAudience,
      namedClasses: clauses?.namedClasses ?? declared.namedClasses,
      explicitSchoolwide: writtenAudience === all && Boolean(explicitSchoolwide),
      key: JSON.stringify([normalize(row.text), alignmentScopeKey(scope)]) };
  });
}

// Exact LCS for bounded windows. For larger windows, unique ordered anchors
// divide the work, with no need to drop any rows from the resulting gaps.
const maxCells = 100_000;
function lcs(left, right, weight) {
  const width = right.length + 1;
  const scores = new Uint32Array((left.length + 1) * width);
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      const cell = i * width + j;
      const match = weight(left[i], right[j]);
      scores[cell] = Math.max(scores[cell + width], scores[cell + 1],
        match ? match + scores[cell + width + 1] : 0);
    }
  }
  const pairs = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const cell = i * width + j;
    const match = weight(left[i], right[j]);
    if (match && scores[cell] === match + scores[cell + width + 1]) pairs.push([i++, j++]);
    else if (scores[cell] === scores[cell + 1]) j++;
    else i++;
  }
  return pairs;
}

function uniqueIndices(rows) {
  const indices = new Map();
  rows.forEach(({ key }, index) => indices.set(key, indices.has(key) ? -1 : index));
  return indices;
}

function uniqueAnchors(left, right) {
  const from = uniqueIndices(left);
  const to = uniqueIndices(right);
  const candidates = [];
  const ends = [];
  for (const [key, i] of from) {
    const j = to.get(key) ?? -1;
    if (i < 0 || j < 0) continue;
    let lo = 0;
    let hi = ends.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (candidates[ends[mid]].j < j) lo = mid + 1;
      else hi = mid;
    }
    const previous = ends[lo - 1];
    ends[lo] = candidates.length;
    candidates.push({ i, j, previous });
  }
  const result = [];
  for (let cursor = ends.at(-1); cursor !== undefined; cursor = candidates[cursor].previous) {
    const { i, j } = candidates[cursor];
    result.push([i, j]);
  }
  return result.reverse();
}

const equal = (a, b) => Number(a.key === b.key);
// Repeated keys may leave an oversized window with no unique anchors. Use
// nearest ordered occurrences within that window without a quadratic table.
function orderedOccurrences(left, right) {
  function index(rows) {
    const positions = new Map();
    rows.forEach(({ key }, i) => {
      if (!positions.has(key)) positions.set(key, { indices: [], cursor: 0 });
      positions.get(key).indices.push(i);
    });
    return (key, min) => {
      const bucket = positions.get(key);
      if (!bucket) return Infinity;
      while (bucket.indices[bucket.cursor] < min) bucket.cursor++;
      return bucket.indices[bucket.cursor] ?? Infinity;
    };
  }
  const from = index(left);
  const to = index(right);
  const pairs = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (equal(left[i], right[j])) {
      pairs.push([i++, j++]);
      continue;
    }
    const nextLeft = from(right[j].key, i + 1);
    const nextRight = to(left[i].key, j + 1);
    if (nextLeft === Infinity && nextRight === Infinity) {
      i++;
      j++;
    } else if (nextRight - j <= nextLeft - i) {
      j = nextRight;
    } else {
      i = nextLeft;
    }
  }
  return pairs;
}

function exactAnchors(left, right) {
  const pairs = [];
  let start = 0;
  while (left[start] && right[start] && equal(left[start], right[start])) {
    pairs.push([start, start]);
    start++;
  }
  let a = left.length;
  let b = right.length;
  while (a > start && b > start && equal(left[a - 1], right[b - 1])) {
    a--;
    b--;
  }
  const one = left.slice(start, a);
  const two = right.slice(start, b);
  if (one.length && two.length) {
    if (one.length * two.length <= maxCells) {
      for (const [i, j] of lcs(one, two, equal)) pairs.push([i + start, j + start]);
    } else {
      const anchors = uniqueAnchors(one, two);
      let i0 = 0;
      let j0 = 0;
      for (const [i, j] of [...anchors, [one.length, two.length]]) {
        if (i > i0 && j > j0) {
          const from = one.slice(i0, i);
          const to = two.slice(j0, j);
          const local = from.length * to.length <= maxCells ? lcs(from, to, equal) : orderedOccurrences(from, to);
          for (const [x, y] of local) {
            pairs.push([start + i0 + x, start + j0 + y]);
          }
        }
        if (i < one.length) pairs.push([start + i, start + j]);
        i0 = i + 1;
        j0 = j + 1;
      }
    }
  }
  while (a < left.length) pairs.push([a++, b++]);
  return pairs;
}

function scopeRuns(rows) {
  const runs = [];
  for (const row of rows) {
    const last = runs.at(-1);
    const scope = alignmentScopeKey(row.scope);
    if (last && last.scope === scope && last.section === row.section && !row.inlineAudience &&
        !last.rows[0].inlineAudience) last.rows.push(row);
    else runs.push({ scope, section: row.section, rows: [row] });
  }
  for (const run of runs) {
    run.bodies = new Set(run.rows.map(({ body }) => body).filter(Boolean));
    run.instructions = new Set();
    for (const body of run.bodies) {
      const construction = /(?:에서|으로|부터|까지|에게)\s+[가-힣]{2,}[^!?。]*[.!?。]?$/u.exec(body);
      if (construction) run.instructions.add(construction[0]);
    }
  }
  return runs;
}

function correspondence(left, right) {
  const a = left.rows[0];
  const b = right.rows[0];
  if (a.sectionLabel !== b.sectionLabel) {
    if (a.inlineAudience || b.inlineAudience || (a.section && b.section && a.section !== b.section)) return 0;
    // Inherited relevance can change when the heading itself is edited.
    const sentences = new Set(left.rows.filter((row) => !row.heading && row.body).map(({ body }) => body));
    return right.rows.some((row) => !row.heading && sentences.has(row.body)) ? 5 : 0;
  }
  if (a.sectionLabel === null && a.section !== b.section) return 0;
  for (const body of left.bodies) {
    if (right.bodies.has(body)) return 5;
  }
  if (left.scope === right.scope) return 4;
  if (a.heading && b.heading && a.body === b.body) return 3;
  for (const instruction of left.instructions) {
    if (right.instructions.has(instruction)) return 2;
  }
  return 0;
}

function* changes(left, right, anchors) {
  let previousLeft = 0;
  let previousRight = 0;
  for (const [i, j] of [...anchors, [left.length, right.length]]) {
    yield [left.slice(previousLeft, i), right.slice(previousRight, j)];
    previousLeft = i + 1;
    previousRight = j + 1;
  }
}

function alignRuns(before, after) {
  if (before.length * after.length <= maxCells) return lcs(before, after, correspondence);

  // Keep corresponding scope switches in a large gap even when none of the
  // edition-aware sentence keys matched. The run body excludes its audience.
  const byBody = (run) => ({ key: JSON.stringify([...run.bodies]) });
  const byScope = (run) => ({ key: JSON.stringify([run.rows[0].sectionLabel, run.scope]) });
  const bodyAnchors = exactAnchors(before.map(byBody), after.map(byBody))
    .filter(([i, j]) => correspondence(before[i], after[j]));
  const pairs = [];
  let a = 0;
  let b = 0;
  for (const [i, j] of [...bodyAnchors, [before.length, after.length]]) {
    if (a < i && b < j) {
      const left = before.slice(a, i);
      const right = after.slice(b, j);
      const local = left.length * right.length <= maxCells
        ? lcs(left, right, correspondence)
        : orderedOccurrences(left.map(byScope), right.map(byScope));
      for (const [x, y] of local) pairs.push([a + x, b + y]);
    }
    if (i < before.length) pairs.push([i, j]);
    a = i + 1;
    b = j + 1;
  }
  return pairs;
}

function* readingOrderGap(before, after) {
  const left = before.flatMap(({ rows }) => rows);
  const right = after.flatMap(({ rows }) => rows);
  const [old] = left;
  const [next] = right;
  const shape = ({ body }) => body.replace(/\p{Nd}+/gu, '0');
  if (left.length === 1 && right.length === 1 && !old.heading && !next.heading &&
      old.section === next.section && old.sectionLabel === next.sectionLabel &&
      alignmentScopeKey(old.scope) !== alignmentScopeKey(next.scope) &&
      ((old.inlineAudience && old.writtenAudience) || (next.inlineAudience && next.writtenAudience)) &&
      /[가-힣]{2,}[.!?。！？]*$/u.test(old.body) && shape(old) === shape(next)) {
    yield [left, right];
    return;
  }
  for (const { rows } of before) yield [rows, []];
  for (const { rows } of after) yield [[], rows];
}

function* groupGap(left, right, readingOrder) {
  const before = scopeRuns(left);
  const after = scopeRuns(right);
  const pairs = alignRuns(before, after);
  let a = 0;
  let b = 0;
  for (const [i, j] of [...pairs, [before.length, after.length]]) {
    if (i - a === 1 && j - b === 1) {
      const oldRows = before[a].rows;
      const newRows = after[b].rows;
      const [old] = oldRows;
      const [next] = newRows;
      if (oldRows.length === 1 && newRows.length === 1 && old.inlineAudience && next.inlineAudience &&
          old.section === next.section && old.sectionLabel === next.sectionLabel) {
        yield [oldRows, newRows];
        a++;
        b++;
      }
    }
    if (readingOrder && a < i && b < j) {
      yield* readingOrderGap(before.slice(a, i), after.slice(b, j));
      a = i;
      b = j;
    } else {
      while (a < i) yield [before[a++].rows, []];
      while (b < j) yield [[], after[b++].rows];
    }
    if (i < before.length) yield [before[a++].rows, after[b++].rows];
  }
}

function applies(scope, grade, classNumber) {
  const rooms = scope[grade - 1];
  return rooms === '*' || rooms === '?' || rooms.split(',').includes(String(classNumber));
}

const conditionEnding = /(?<![가-힣])(?:[가-힣]+면(?=$|[\s,.;:!?])|[가-힣]+\s*(?:는|은|된|일)\s*경우|[가-힣]+\s*때(?:에[는]?|엔|만)?(?=$|[\s,.;:!?])|[가-힣]+(?:\s+시(?:에는|에|엔|만)?|시(?:에는|엔|만))(?=$|[\s,.;:!?])|[가-힣]+거든(?=$|[\s,.;:!?])|조건으로)/gu;
function conditional(text) {
  for (const { 0: match, index } of text.matchAll(conditionEnding)) {
    if (match.endsWith('면')) {
      const host = match.at(-2);
      const coda = (host.charCodeAt(0) - 0xAC00) % 28;
      if (![0, 8].includes(coda)) continue;
      if (/^\s*(?:[이가은는을를]|에서)(?:\s|$)/u.test(text.slice(index + match.length))) continue;
    }
    return true;
  }
  return false;
}

const dateToken = /\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\s*월\s*\d{1,2}\s*일|[월화수목금토일]요일/u.source;
const timeToken = /(?:오[전후]\s*)?(?:\d{1,2}:\d{2}|\d{1,2}\s*시(?![간각])(?:\s*\d{1,2}\s*분)?)|정오|자정/u.source;
const placeContext = '(?:' + /\s+/.source + spatialRelation + ')?' +
  /(?=$|[^\p{L}\p{N}]|(?:에서|으로|까지|부터|[에로은는이을과와]|입니다|이에요|예요)(?=$|[^\p{L}\p{N}]))/u.source;
const tokens = new RegExp([
  '(?<date>' + dottedDate + '|' + dateToken + ')',
  '(?<time>' + timeToken + ')',
  '(?<place>' + /(?<![\p{L}\p{N}])/u.source + venue + placeContext + ')',
  /(?<number>\d+(?:[.,]\d+)?|(?<![가-힣])(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)(?=\s*(?:개|장|명|권|번|쪽|대|벌|켤레|자루|마리|통)(?:$|\s|[을를이은만도에씩]|[.,!?])))/u.source,
].join('|'), 'gu');

function markable(row) {
  return [...row.text.matchAll(tokens)].flatMap((match) => {
    const kind = Object.keys(match.groups).find((name) => match.groups[name] !== undefined);
    const parts = kind === 'place' ? match[0].matchAll(/\S+/gu) : [{ 0: match[0], index: 0 }];
    return Array.from(parts, ({ 0: text, index }) => {
      const start = row.start + match.index + index;
      return { key: JSON.stringify([kind, normalize(text)]), kind, start, end: start + text.length, text };
    });
  });
}

function changedMarks(before, after) {
  const marks = new Map();
  function describe(row) {
    const spans = markable(row);
    const parts = [];
    let start = 0;
    for (const span of spans) {
      parts.push(row.text.slice(start, span.start - row.start), span.kind);
      start = span.end - row.start;
    }
    parts.push(row.text.slice(start));
    const lead = parts[0].match(/[\p{L}]{2,}/gu) ?? [];
    return { id: row.id, spans, key: JSON.stringify(parts.map(normalize)), lead };
  }
  function markPair(a, b) {
    const left = a?.spans ?? [];
    const right = b?.spans ?? [];
    const unchanged = a && b && a.key === b.key
      ? left.flatMap(({ key }, i) => key === right[i].key ? [[i, i]] : [])
      : exactAnchors(left, right);
    for (const [oldSpans, newSpans] of changes(left, right, unchanged)) {
      for (const [row, spans] of [[a, oldSpans], [b, newSpans]]) {
        if (!spans.length) continue;
        if (!marks.has(row.id)) marks.set(row.id, []);
        marks.get(row.id).push(...spans.map(({ key, ...span }) => span));
      }
    }
  }
  const left = before.map(describe);
  const right = after.map(describe);
  const pairs = exactAnchors(left, right);
  for (const [i, j] of pairs) markPair(left[i], right[j]);
  for (const [oldRows, newRows] of changes(left, right, pairs)) {
    const similar = (a, b) => a.lead.filter((word) => b.lead.includes(word)).length;
    const matched = oldRows.length * newRows.length <= maxCells ? lcs(oldRows, newRows, similar) : [];
    for (const [i, j] of matched) markPair(oldRows[i], newRows[j]);
    for (const [oldGap, newGap] of changes(oldRows, newRows, matched)) {
      for (const row of oldGap) markPair(row, undefined);
      for (const row of newGap) markPair(undefined, row);
    }
  }
  return marks;
}

function explicitValue(text) {
  const match = /^(날짜|행사 날짜|시간|시각|시작 시간|종료 시간)\s*[:：]\s*(\d{4}-\d{2}-\d{2}|\d{2}:\d{2})$/u.exec(text);
  if (!match) return null;
  const [, label, value] = match;
  if (label.endsWith('날짜')) {
    if (!/^[1-9]\d{3}-\d{2}-\d{2}$/u.test(value)) return null;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value
      ? null : { label, kind: 'date', value };
  }
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(value) ? { label, kind: 'time', value } : null;
}

function explicitBonus(before, after) {
  if (before.length !== 1 || after.length !== 1) return undefined;
  const a = explicitValue(before[0].text);
  const b = explicitValue(after[0].text);
  if (!a || !b || a.label !== b.label || a.value === b.value) return undefined;
  return { kind: a.kind, before: a.value, after: b.value };
}

export function noticeInputError(text) {
  if (text.length > 24_000 || !text.trim()) return 'invalid-text';
  const rows = segment(text, 'original');
  if (rows.length > 400 || rows.some((row) => row.text.length > 1_200)) return 'segment-limit';
}

function* changedGroups(original, revised, grade, classNumber, readingOrder = false) {
  if (typeof original !== 'string' || typeof revised !== 'string') {
    throw new TypeError('Expected two plain notice strings');
  }
  if (!grades.includes(grade) || !Number.isSafeInteger(classNumber) || classNumber < 1) {
    throw new RangeError('Expected grade 1–6 and a positive integer class number');
  }
  const before = scopedRows(original, 'original', readingOrder);
  const after = scopedRows(revised, 'revised', readingOrder);
  for (const [left, right] of changes(before, after, exactAnchors(before, after))) {
    yield* groupGap(left, right, readingOrder);
  }
}

function changeCard(oldRows, newRows) {
  const marks = changedMarks(oldRows, newRows);
  const original = oldRows.map(evidence);
  const revised = newRows.map(evidence);
  const card = { original, revised, conditional: [...original, ...revised].some((row) => row.conditional) };
  const bonus = explicitBonus(oldRows, newRows);
  if (bonus) card.bonus = bonus;
  return card;

  function evidence({ side, id, start, end, text }) {
    return { side, id, start, end, text, conditional: conditional(text), highlights: marks.get(id) ?? [] };
  }
}

export function compareChangedSentences(original, revised, grade, classNumber) {
  const cards = [];
  for (const [oldRows, newRows] of changedGroups(original, revised, grade, classNumber)) {
    if ([...oldRows, ...newRows].some(({ scope }) => applies(scope, grade, classNumber))) {
      cards.push(changeCard(oldRows, newRows));
    }
  }
  return { cards };
}

export function compareReadingOrder(original, revised, grade, classNumber) {
  const selectedOnly = [];
  const selectedOther = [];
  const schoolwide = [];
  const general = [];
  const otherGradeCards = [];
  function editionTier(rows) {
    if (rows.some(({ writtenAudience, inheritedAudience }) => {
      const audience = inheritedAudience?.written ?? writtenAudience;
      return audience && audience !== all && applies(audience, grade, classNumber);
    })) return 1;
    if (rows.length && rows.every(({ writtenAudience, inheritedAudience, scope, text }) =>
      inheritedAudience ? inheritedAudience.written[grade - 1] === ''
        : writtenAudience?.[grade - 1] === '' && !applies(scope, grade, classNumber) &&
          !otherAudienceCue.test(text))) return 3;
    return 2;
  }
  function exclusivelySelected({ writtenAudience, inheritedAudience, namedClasses }) {
    const audience = inheritedAudience?.written ?? writtenAudience;
    return audience && audience !== all &&
      audience.every((rooms, index) => index === grade - 1
        ? rooms === '*' || rooms === String(classNumber) : rooms === '') &&
      // A grade-wide declaration absorbs class restrictions in the scope
      // union. Keep separately named classes available for ordering.
      (inheritedAudience?.namedClasses ?? namedClasses).every((room) => room === classNumber);
  }
  for (const [oldRows, newRows] of changedGroups(original, revised, grade, classNumber, true)) {
    const rows = [...oldRows, ...newRows];
    const audienceUnspecified = rows.some(({ writtenAudience, inheritedAudience }) => !writtenAudience && !inheritedAudience);
    const tier = Math.min(editionTier(oldRows), editionTier(newRows));
    const card = { ...changeCard(oldRows, newRows), tier, audienceUnspecified };
    if (tier === 1) {
      (rows.every(exclusivelySelected) ? selectedOnly : selectedOther).push(card);
    } else if (tier === 2) {
      (rows.some(({ explicitSchoolwide }) => explicitSchoolwide) ? schoolwide : general).push(card);
    } else {
      otherGradeCards.push(card);
    }
  }
  return { defaultCards: [...selectedOnly, ...selectedOther, ...schoolwide, ...general], otherGradeCards };
}
