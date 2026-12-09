const MAX_LENGTH = 24_000;
const MAX_SEGMENTS = 400;
const MAX_SEGMENT_LENGTH = 1_200;

const normalize = (text) => text.normalize('NFC').trim().replace(/\s+/gu, ' ');

function segment(input) {
  const spans = [];
  // Consume dotted date components before looking for sentence-ending periods.
  const boundaries = /(?<dottedDate>(?<!\d)\d{4}\.[^\S\r\n]*\d{1,2}\.[^\S\r\n]*\d{1,2}(?!\d))|\r\n|[\r\n]|[。！？!?]+|[.]+(?=\s|$)/gu;
  let start = 0;
  let sectionBreak = false;
  function add(end) {
    const raw = input.slice(start, end);
    const text = raw.trim();
    if (!text) return false;
    const offset = input.indexOf(text, start);
    spans.push({
      key: normalize(text), sectionBreak,
      evidence: { start: offset, end: offset + text.length, text },
      rawEvidence: { start, end, text: raw },
    });
    sectionBreak = false;
    return true;
  }
  for (const match of input.matchAll(boundaries)) {
    if (match.groups.dottedDate) continue;
    const newline = /^[\r\n]/u.test(match[0]);
    const end = match.index + match[0].length;
    if (!newline && /^\s*(?:\d+|[가-하]|[A-Za-z])\.$/u.test(input.slice(start, end))) continue;
    const added = add(newline ? match.index : end);
    if (newline && !added) {
      // The empty remainder after a sentence terminator is still on that sentence's line.
      const preceding = input[start - 1];
      if (start === 0 || preceding === '\n' || preceding === '\r') sectionBreak = true;
    }
    if (spans.length > MAX_SEGMENTS) return null;
    start = end;
  }
  add(input.length);
  return spans.length <= MAX_SEGMENTS && spans.every(({ evidence }) => evidence.text.length <= MAX_SEGMENT_LENGTH)
    ? spans : null;
}

const ALL = 'all';
const cohortEntry = String.raw`(?:[1-6]\s*[·,]\s*)*[1-6]학년(?:\s*[1-9]\d*반)?`;
const cohortList = String.raw`(?:전교(?:생)?|전 학년|${cohortEntry}(?:\s*(?:[·,]|및|와|과)\s*${cohortEntry})*)`;
const scopedLine = new RegExp(String.raw`^(${cohortList})(?:\s*(?:은|는|의)\s+|\s*[:：]\s*|\s+(?=\S))(.+)$`, 'u');
const completeCohorts = new RegExp(`^${cohortList}$`, 'u');
const uncertainScope = /(?:학년|[0-9]\s*반|전교|(?:이|해당|우리|각|일부|다른)\s*반|제외|예외|미포함|이외|외에는|외의|빼고|아니라|대상\s*(?:외|아님)|[~～])/u;
const tokenBoundary = /^(?:$|[^\p{L}\p{N}])/u;
const nominalParticle = /^(?:에서|에게|께서|에는|으로|만큼|[이가은는을를도의에과와로])(?=$|[^\p{L}\p{N}])/u;
const conditionalEnding = /(?<stem>[가-힣]+?)(?<ending>\s*(?:으\s*)?(?:시\s*)?면)/gu;
// Lexical homographs in otherwise nominal positions.
const lexicalMyeon = /^(?:수면|도면|인쇄면|화면|라면)$/u;
const conditionalParticle = /(?<=[\p{L}\p{N}\p{Pe}\p{Pf}"'])\s*만/gu;
const particleHost = /[\p{L}\p{N}]+$/u;
const myriadNumber = /^(?:\d+|[일이삼사오육칠팔구십백천]+)$/u;
const openingDelimiter = new Map([
  [')', '('], [']', '['], ['}', '{'], ['）', '（'], ['］', '［'], ['｝', '｛'],
  ['」', '「'], ['』', '『'], ['〉', '〈'], ['》', '《'], ['】', '【'], ['〕', '〔'],
  ['”', '“'], ['’', '‘'], ['"', '"'], ["'", "'"],
]);
const conditionalSi = /(?<![\p{L}\p{N}])(?:[가-힣]+?\s*)?시(?:\s*(?:에는|에|엔|는|만)|(?=$|[^\p{L}\p{N}]))/gu;
const conditionalAttachment = /(?:[\p{L}\p{N}]\s*에\s*(?:한\s*(?:해|하여)|따라)|[한을를]\s*조건으로|[가-힣]거든(?=$|[^\p{L}\p{N}]))/u;
const temporalNoun = /([가-힣])\s*(때|경우|동안|날(?=\s|에|엔|만))/gu;
const timeWindow = /(?:(?:\d{1,2}:\d{2}|\d{4}[-.]\d{1,2}[-.]\d{1,2}|\d+\s*[일시분월]|오늘|내일|당일|정오|자정)\s*(?:이전|이후|이내|부터|까지|사이|[전후](?=$|[\s,;)]|에|만))|\s[전후](?:에[는만]?|부터|까지|만)(?=$|[\s,;)]))/u;
const finalConsonant = (syllable) => (syllable.charCodeAt(0) - 0xAC00) % 28;

function hasDelimitedParticleHost(text) {
  const end = text.length - 1;
  const close = text[end];
  const open = openingDelimiter.get(close);
  if (!open || end === 0) return false;

  if (open === close) {
    const start = text.lastIndexOf(open, end - 1);
    return start >= 0 && /[\p{L}\p{N}]/u.test(text.slice(start + 1, end));
  }

  let depth = 1;
  for (let index = end - 1; index >= 0; index--) {
    if (text[index] === close) depth++;
    if (text[index] === open && --depth === 0) return /[\p{L}\p{N}]/u.test(text.slice(index + 1, end));
  }
  return false;
}

function hasCondition(text, rule, bodyStart) {
  if (conditionalAttachment.test(text)) return true;
  const item = rule?.field === 'required' || rule?.field === 'optional';
  for (const match of text.matchAll(conditionalEnding)) {
    const end = match.index + match[0].length;
    if (end - bodyStart === rule?.optionalCueEnd) continue;
    const { stem, ending } = match.groups;
    const coda = finalConsonant(stem.at(-1));
    // The epenthetic 으 licenses a consonant stem. Plain -면 takes a vowel or ㄹ.
    if (!ending.trimStart().startsWith('으') && coda !== 0 && coda !== 8) continue;
    const following = text.slice(end);
    if (ending !== '면') return true;
    if (nominalParticle.test(following)) continue;
    if ((item || rule?.field === 'place') && lexicalMyeon.test(match[0])) continue;
    // 가면 has two readings. An explicit item slot or a list boundary licenses the noun.
    if (item && match[0] === '가면' && /[:：,·]\s*$/u.test(text.slice(0, match.index)) && /^(?:$|[\s,·])/u.test(following)) continue;
    return true;
  }
  for (const match of text.matchAll(conditionalParticle)) {
    const preceding = text.slice(0, match.index);
    const host = particleHost.exec(preceding)?.[0];
    if (host && (myriadNumber.test(host) || (host === '불' && match[0] === '만'))) continue;
    if (!host && !hasDelimitedParticleHost(preceding)) continue;
    const following = text.slice(match.index + match[0].length);
    if (/^큼/u.test(following)) continue;
    if (tokenBoundary.test(following) || nominalParticle.test(following)) return true;
    // A fused Hangul continuation can still follow an attached particle.
    if (match[0] === '만' && (!host || /[가-힣]$/u.test(host)) && /^[가-힣]/u.test(following)) return true;
  }
  for (const match of text.matchAll(conditionalSi)) {
    if (!/\d\s*$/u.test(text.slice(0, match.index)) &&
      (/시\s*(?:에|엔|는|만)/u.test(match[0]) || /^(?:시|[가-힣]+\s+시|[가-힣]{2,}시)$/u.test(match[0]))) return true;
  }
  // An exact clock accepted by the schedule rule can express an absolute start with 부터.
  if (!rule?.values?.time && timeWindow.test(text)) return true;
  for (const match of text.matchAll(temporalNoun)) {
    const [, syllable, noun] = match;
    const ending = finalConsonant(syllable);
    if (match.index + match[0].length - bodyStart === rule?.itemUseTimeEnd) continue;
    if (noun === '동안' ? syllable === '는' : ending === 8 || (noun !== '때' && ending === 4)) return true;
  }
  return false;
}

function parseCohorts(text) {
  if (/^(?:전교(?:생)?|전 학년)$/u.test(text)) return ALL;
  const grades = new Map();
  const entries = text.matchAll(/((?:[1-6]\s*[·,]\s*)*[1-6])학년(?:\s*([1-9]\d*)반)?/gu);
  for (const [, list, number] of entries) {
    const classNumber = number === undefined ? null : Number(number);
    if (classNumber !== null && !Number.isSafeInteger(classNumber)) return null;
    const group = list.match(/[1-6]/gu);
    if (group.length > 1 && classNumber !== null) return null;
    for (const grade of group) {
      if (!grades.has(grade)) grades.set(grade, new Set());
      grades.get(grade).add(classNumber);
    }
  }
  return [...grades].sort(([a], [b]) => Number(a) - Number(b)).map(([grade, classes]) => [
    Number(grade),
    classes.has(null) ? null : [...classes].sort((a, b) => a - b),
  ]);
}

function applies(scope, grade, classNumber) {
  return scope === ALL || scope?.some(([g, classes]) => g === grade && (classes === null || classes.includes(classNumber)));
}

function scopedToHeading(scope, heading) {
  if (scope === null || heading === null) return null;
  if (heading === ALL) return scope;
  if (scope === ALL) return null;
  const contained = scope.every(([grade, classes]) => {
    const eligible = heading.find(([g]) => g === grade)?.[1];
    return eligible === null || (classes !== null && eligible !== undefined && classes.every((n) => eligible.includes(n)));
  });
  return contained ? scope : null;
}

const datePattern = /^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})월\s*(\d{1,2})일)(?!\d)/u;
const timePattern = /^(?:(\d{2}):(\d{2})|(오전|오후)\s*(\d{1,2})시(?:\s*(\d{1,2})분)?)(?!\d)/u;
const scheduleLabel = /^(일정|일정 날짜|행사 날짜|날짜|시간|시각|시작 시간|시작 시각|출발 시간|출발 시각|종료 시간|종료 시각)\s*[:：]\s*(.*)$/u;

function parseDate(match) {
  const year = match[1] === undefined ? null : Number(match[1]);
  const month = Number(match[2] ?? match[4]);
  const day = Number(match[3] ?? match[5]);
  const leap = year === null || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year !== 0 && day >= 1 && day <= days[month - 1] ? { year, month, day } : null;
}

function parseTime(match) {
  const minute = Number(match[2] ?? match[5] ?? 0);
  if (minute > 59) return null;
  if (match[1] !== undefined) {
    const hour = Number(match[1]);
    return hour < 24 ? { hour, minute } : null;
  }
  const clockHour = Number(match[4]);
  if (clockHour < 1 || clockHour > 12) return null;
  return { hour: clockHour % 12 + (match[3] === '오후' ? 12 : 0), minute };
}

function dateValue(text) {
  const match = datePattern.exec(text);
  return match?.[0] === text ? parseDate(match) : null;
}

function timeValue(text) {
  const match = timePattern.exec(text);
  return match?.[0] === text ? parseTime(match) : null;
}

function scheduleRule(body) {
  const labeled = scheduleLabel.exec(body);
  if (labeled) {
    const [, label, text] = labeled;
    if (label.endsWith('날짜')) return { field: 'schedule', label, values: { date: dateValue(text) } };
    if (label !== '일정') return { field: 'schedule', label, values: { time: timeValue(text) } };
    const date = datePattern.exec(text);
    if (date?.[0] === text) return { field: 'schedule', label, values: { date: parseDate(date) } };
    if (date && /^\s+(?:(?:오전|오후|점심|아침|저녁)\s|[0-9]{1,2}:)/u.test(text.slice(date[0].length))) {
      return { field: 'schedule', label, values: {
        date: parseDate(date), time: timeValue(text.slice(date[0].length).trim()),
      } };
    }
    return { field: 'schedule', label, values: { time: timeValue(text) } };
  }
  const named = /^(시작|종료|출발) (?:시각|시간)은 (.+)입니다$/u.exec(body);
  const action = /^(?:(활동은) )?(.+?)에 (시작|종료|출발)합니다$/u.exec(body);
  const timedAction = /^(.+?)부터 ([가-힣]+(?: [가-힣]+){0,3}) 시작합니다$/u.exec(body);
  if (named || action || timedAction) {
    const text = named?.[2] ?? action?.[2] ?? timedAction[1];
    const label = named?.[1] ?? action?.[3] ?? `시작: ${timedAction[2]}`;
    const date = dateValue(text);
    return { field: 'schedule', label, values: date ? { date } : { time: timeValue(text) } };
  }
  return null;
}

const politeHada = '(?:합니다|해요|하지요|하죠)';
const permission = new RegExp(String.raw`^참여(?:할\s*수(?:가|는|도)?\s*있(?:습니다|어요|지요|죠)|(?:가|는|도)?\s*가능${politeHada})$`, 'u');
const prepareVerb = String.raw`준비(?:하(?:시)?|해\s*주(?:시)?)기(?:를)?`;
const prepareNoun = '준비(?:를|도)?';
const prepareRequestVerb = new RegExp(String.raw`^(.+?)(?:을|를)\s+(${prepareVerb}\s+바(?:랍니다|라요))$`, 'u');
const prepareRequestNoun = new RegExp(String.raw`^(.+?)\s+(${prepareNoun}\s+부탁(?:드(?:립니다|려요)|${politeHada}))$`, 'u');
// A single adnominal predicate, optionally with its object, supplies the time of use.
const itemPurpose = /^(?<useModifier>(?<useContext>(?:[가-힣]+[을를] )?[가-힣]*(?<adnominalEnding>[가-힣])\s*때) (?:쓸|사용할|활용할)|.+? 쓸) (?<item>.+)$/u;
const requiredItemRequest = /^(.+?)[을를] (?:꼭 가져오세요|준비하세요)$/u;
const uncertainPreparation = /(?:되도록|가급적|가능한|필요한|원하는|희망하는|굳이|혹시|아직|(?:^|\s)(?:안|못)\s+)/u;
const uncertainRequestTarget = /(?:에게|한테|께|에서|으로|에는|에선|만은|[은는을를])(?:\s|$)|(?:^|\s)(?:반드시|꼭|미리|직접|각자|함께)\s+/u;
const topicParticle = /([가-힣])([은는])(?=\s|$)/gu;
const itemAdjectiveStem = '(?:작|적|짧|낮|얇|굵|좁|넓|깊|높|밝|맑)';
const itemConsonantVerbStem = '(?:접|넣|담|묶|꽂|찍|닦|씻)';
const itemDerivedVerbBase = '(?:동봉|포장|세척|건조|가공|재사용|재활용)';
const itemPotential = `(?:${itemConsonantVerbStem}을|${itemDerivedVerbBase}(?:할|될)|쓸) 수 있는`;
// A recognized adnominal ending only belongs to a modifier when a head can follow it.
const itemModifier = new RegExp(String.raw`^(?:(?:${itemAdjectiveStem}|${itemConsonantVerbStem})은|${itemConsonantVerbStem}는|${itemDerivedVerbBase}(?:한|된|하는|되는)|${itemPotential}) (?=[\p{L}\p{N}])`, 'u');

function itemHead(item) {
  let head = item;
  let modifier;
  while ((modifier = itemModifier.exec(head))) head = head.slice(modifier[0].length);
  return head;
}

const choice = String.raw`(?:있으|(?:원|희망)하(?:시)?)면`;
const choicePrefix = new RegExp(String.raw`^(${choice})(?:,\s*|\s+)(.+)$`, 'u');
const selectionSuffix = new RegExp(String.raw`^(.+?)(?:\s*\(\s*(선택(?:\s*사항)?|${choice})\s*\)|\s+(선택))$`, 'u');
const selectionPredicate = /^(.+?)(?:은|는) 선택(?:입니다|이에요|이죠|이지요)$/u;
const selectionItem = /^(.+?)(?:은|는) 선택 준비물(?:입니다|이에요|이죠|이지요)$/u;
const itemImperative = String.raw`(?:(?:준비|지참)(?:하세요|해\s*주세요)|가져(?:오세요|와\s*주세요))`;
const itemPermission = String.raw`(?:(?:준비|지참)(?:해|하셔)|가져(?:와|오셔))도\s*(?:됩니다|돼요|돼죠|되지요|좋습니다|좋아요)`;
const preparationAction = String.raw`(?:${itemImperative}|${itemPermission}|${prepareVerb}\s+바(?:랍니다|라요))`;
const itemAction = new RegExp(String.raw`^(.+?)[을를] (?:꼭 )?${preparationAction}$`, 'u');
const availableItem = /^(?<item>.+?)(?<particle>[이가은는])\s+(?<cue>있으면)(?:(?:,\s*|\s+)(?<action>.+))?$/du;
const implicitItemAction = new RegExp(String.raw`^(?:꼭 )?${preparationAction}$`, 'u');
const relativeTime = /(?:^|\s)(?:전|후|직전|직후|이전|이후|뒤)(?:에[는만]?|부터|까지|만)?(?=$|[\s,])/u;
const otherAction = new RegExp(String.raw`(?:참여|참가|신청|등록|환불|반환|취소|이동|입장)(?:하[가-힣]*|해|됩니다|돼요|$)(?=$|\s)|(?:하세요|주세요|합니다|드립니다|드려요|됩니다|돼요|입니다|이에요)(?=$|\s)|${itemPermission}$`, 'u');

function optionalItem(target, label) {
  const prefix = choicePrefix.exec(target);
  const available = availableItem.exec(target);
  if (available) {
    const { item, particle, action } = available.groups;
    const takesVowel = /^[가-힣]$/u.test(item.at(-1)) && finalConsonant(item.at(-1)) === 0;
    const sameItem = action ? implicitItemAction.test(action) || itemAction.exec(action)?.[1] === item : label;
    if (sameItem && takesVowel === /^[가는]$/u.test(particle)) {
      return { target: item, cueEnd: available.indices.groups.cue[1], grammaticalTarget: true };
    }
  }
  const body = prefix?.[2] ?? target;
  const explicitlyOptional = label === '선택 준비물';
  const nounRequest = prefix || explicitlyOptional ? prepareRequestNoun.exec(body) : null;
  const action = itemAction.exec(body);
  const requestTarget = action?.[1] ?? nounRequest?.[1].replace(/의$/u, '');
  const item = requestTarget ?? (label ? body : null);
  const explicitItem = selectionItem.exec(body);
  if (explicitItem && !prefix) return { target: explicitItem[1] };
  if (item === null) return null;
  const suffix = selectionSuffix.exec(item);
  const predicate = label ? selectionPredicate.exec(item) : null;
  // Two markers leave the attachment of the second one to the condition scan.
  if (prefix) return { target: item, cueEnd: prefix[1].length, targetStart: prefix[0].length - prefix[2].length,
    grammaticalTarget: requestTarget !== undefined };
  if (predicate) return { target: predicate[1], singleItem: true };
  if (!suffix) return explicitlyOptional && requestTarget !== undefined
    ? { target: requestTarget, grammaticalTarget: true } : null;
  const marker = suffix[2] ?? suffix[3];
  return { target: suffix[1], singleItem: true, grammaticalTarget: requestTarget !== undefined,
    cueEnd: marker.startsWith('선택') ? undefined : item.lastIndexOf(marker) + marker.length };
}

function requirementRule(body) {
  const labeled = /^(필수 준비물|선택 준비물|준비물)\s*[:：]\s*(.*)$/du.exec(body)
    ?? /^(필수 준비물|선택 준비물|준비물)은 (.+)입니다$/du.exec(body);
  const labelStart = labeled?.indices[2][0] ?? 0;
  const optional = optionalItem(labeled?.[2] ?? body, labeled?.[1]);
  const required = requiredItemRequest.exec(body);
  const verbRequest = prepareRequestVerb.exec(body);
  const nounRequest = prepareRequestNoun.exec(body);
  const request = verbRequest ?? nounRequest;
  if (!labeled && !optional && !required && !request) return null;
  const field = optional || labeled?.[1].startsWith('선택') ? 'optional' : 'required';
  const target = optional?.target ?? labeled?.[2] ?? required?.[1] ?? request[1];
  const purpose = (required || optional) && itemPurpose.exec(target)?.groups;
  const text = (purpose?.item ?? (nounRequest && !optional ? target.replace(/의$/u, '') : target)).trim();
  const items = text.split(/\s*[,·]\s*/u);
  const useTime = items.length === 1 && purpose?.useContext && finalConsonant(purpose.adnominalEnding) === 8
    ? purpose.useContext : null;
  const targetForCheck = useTime || field === 'optional' ? itemHead(text) : text;
  const checkTarget = request || required || (optional && (!labeled || optional.grammaticalTarget));
  const valid = !(optional && labeled?.[1].startsWith('필수')) && (!optional?.singleItem || items.length === 1) &&
    (field !== 'optional' || !(relativeTime.test(target) || otherAction.test(target))) &&
    !uncertainPreparation.test(text) && (!checkTarget || !uncertainRequestTarget.test(targetForCheck)) &&
    items.every((item) => /^[\p{L}\p{N}][\p{L}\p{N} -]*$/u.test(item)
    && !/(?:조건|가능|필요|또는|혹은|이나 |없음|미정|추후|제외|않|필수|선택|포함|별도|권장|금지|및|와 |과 | 등$)/u.test(item));
  return {
    field, label: purpose?.useModifier ?? '', value: valid && new Set(items).size === items.length ? items : null,
    itemHasTopic: field === 'optional' && items.some((item) => [...itemHead(item).matchAll(topicParticle)]
      .some(([, host, particle]) => (finalConsonant(host) === 0) === (particle === '는'))),
    // Mark the temporal expression within the item modifier for the condition scan.
    itemUseTimeEnd: valid && useTime ? labelStart + (optional?.targetStart ?? 0) + useTime.length : undefined,
    optionalCueEnd: valid && optional?.cueEnd ? labelStart + optional.cueEnd : undefined,
    wording: optional ? undefined : request?.[2],
  };
}

function describeRule(body, rawText) {
  const place = /^(집합 장소|장소|모임 장소)\s*[:：]\s*(.*)$/u.exec(body);
  if (place) {
    const raw = /(?:집합\s+장소|모임\s+장소|장소)\s*[:：]([^\r\n]*)$/u.exec(rawText);
    const value = raw?.[1].trim().replace(/[.。]$/u, '').trim();
    const valid = value && /^[\p{L}\p{N} ()·-]+$/u.test(value)
      && !/(?:또는|혹은|이나 | 및 |미정|추후|없음|입니다|합니다|주세요|부터|까지|모여|이동)/u.test(value);
    return { field: 'place', label: place[1], value: valid ? value : null };
  }
  if (permission.test(body)) return { field: 'permission', label: '', value: true, wording: body };
  return requirementRule(body) ?? scheduleRule(body);
}

function fieldHint(body) {
  if (/(?:준비(?:물|하|해|를|도|\s)|가져|지참)/u.test(body)) return 'requirement';
  if (/(?:장소|모이는 곳|모여|모입니다|만납니다|집합|기다려)/u.test(body)) return 'place';
  return null;
}

function describe(items) {
  let sectionScope = ALL;
  let sectionKey = '';
  let headingEvidence = null;
  return items.map((item) => {
    if (item.sectionBreak) {
      sectionScope = ALL;
      sectionKey = '';
      headingEvidence = null;
    }
    const header = /^\[([^\]]+)\]$|^([^:：]+)[:：]$/u.exec(item.key);
    const heading = (header?.[1] ?? header?.[2])?.trim();
    // An empty field label is still a field. Other standalone headings end scope.
    if (header && (header[1] || (heading !== '참여 대상' && !describeRule(item.key, item.evidence.text)))) {
      sectionScope = completeCohorts.test(heading) ? parseCohorts(heading) : null;
      sectionKey = item.key;
      headingEvidence = item.rawEvidence;
      return { ...item, evidence: headingEvidence, exactKey: item.key, scope: null, rule: null };
    }

    const text = item.key.replace(/[.。]$/u, '');
    const audienceLabel = /^참여 대상\s*[:：]\s*(.+)$/u.exec(text);
    const scoped = scopedLine.exec(text);
    const body = scoped?.[2] ?? text;
    const candidate = audienceLabel ? null : describeRule(body, item.evidence.text);
    const blocked = candidate?.itemHasTopic || hasCondition(text, candidate, text.length - body.length);
    const evidence = blocked ? item.rawEvidence : item.evidence;
    if (audienceLabel) {
      const targets = audienceLabel[1];
      const value = completeCohorts.test(targets) && !blocked ? parseCohorts(targets) : null;
      const rule = sectionScope === ALL && value !== null ? { field: 'audience', label: '', value } : null;
      return { ...item, evidence, exactKey: JSON.stringify([sectionKey, item.key]), scope: null, rule, hint: 'audience', headingEvidence };
    }

    const scope = uncertainScope.test(body) ? null
      : scoped ? scopedToHeading(parseCohorts(scoped[1]), sectionScope) : sectionScope;
    const rule = blocked ? null : candidate;
    return {
      ...item, evidence, scope, rule, hint: candidate?.field ?? fieldHint(body), headingEvidence,
      exactKey: JSON.stringify([sectionKey, item.key, rule?.field === 'place' ? rule.value : null]),
    };
  });
}

function ruleKey(item) {
  if (!item.rule || (item.scope === null && item.rule.field !== 'audience')) return null;
  return JSON.stringify([item.rule.field, item.rule.label, item.scope]);
}

const severityOf = { audience: 1, date: 1, time: 1, place: 1, required: 2, optional: 3, wording: 4 };
const fieldOrder = Object.keys(severityOf);

function displayValue(field, value) {
  if (value === null) return null;
  if (field === 'time') {
    const period = value.hour < 12 ? '오전' : '오후';
    return `${period} ${value.hour % 12 || 12}시${value.minute ? ` ${value.minute}분` : ''}`;
  }
  if (field === 'date') return `${value.year === null ? '' : `${value.year}년 `}${value.month}월 ${value.day}일`;
  if (field === 'audience') return value ? '참여' : '참여 대상 아님';
  return value;
}

function confirm(original, revised, field, before, after) {
  return {
    field, severity: severityOf[field], before, after,
    display: { before: displayValue(field, before), after: displayValue(field, after) },
    evidence: {
      original: original?.headingEvidence ? original.rawEvidence : original?.evidence ?? null,
      revised: revised?.headingEvidence ? revised.rawEvidence : revised?.evidence ?? null,
    },
    ...(original?.headingEvidence || revised?.headingEvidence ? {
      supportingEvidence: { original: original?.headingEvidence ?? null, revised: revised?.headingEvidence ?? null },
    } : {}),
  };
}

const isRequirement = (field) => field === 'required' || field === 'optional';

function compareRules(original, revised, grade, classNumber, confirmed, needsReview) {
  const left = original.rule;
  const right = revised.rule;
  const { field } = left;
  const add = (type, before, after) => confirmed.push(confirm(original, revised, type, before, after));
  const uncertain = () => needsReview.push(review([original], [revised], 'unknown-or-incomparable-value'));
  if (field === 'audience') {
    const before = applies(left.value, grade, classNumber);
    const after = applies(right.value, grade, classNumber);
    if (before !== after) add(field, before, after);
  } else if (!applies(original.scope, grade, classNumber)) {
    return;
  } else if (field === 'schedule') {
    let unknown = false;
    for (const type of new Set([...Object.keys(left.values), ...Object.keys(right.values)])) {
      const before = left.values[type];
      const after = right.values[type];
      if (!before || !after || (type === 'date' && (before.year === null) !== (after.year === null))) {
        unknown = true;
      } else if (JSON.stringify(before) !== JSON.stringify(after)) {
        add(type, before, after);
      }
    }
    if (unknown) uncertain();
  } else if (left.value === null || right.value === null) {
    uncertain();
  } else if (isRequirement(field)) {
    if (field !== right.field) {
      for (const item of left.value) add(field, item, null);
      for (const item of right.value) add(right.field, null, item);
      return;
    }
    const removed = left.value.filter((value) => !right.value.includes(value));
    const added = right.value.filter((value) => !left.value.includes(value));
    if (removed.length === 1 && added.length === 1) {
      add(field, removed[0], added[0]);
    } else {
      for (const value of added) add(field, null, value);
      for (const value of removed) add(field, value, null);
    }
    if (!removed.length && !added.length && left.wording && right.wording && left.wording !== right.wording) {
      add('wording', left.wording.split(' ').at(-1), right.wording.split(' ').at(-1));
    }
  } else if (field === 'permission') {
    if (left.wording !== right.wording) add('wording', left.wording, right.wording);
  } else if (left.value !== right.value) {
    add(field, left.value, right.value);
  }
}

function compareUnpaired(part, remaining, grade, classNumber, keys, confirmed, needsReview) {
  const unresolved = { original: [], revised: [] };
  let relevant = false;
  for (const [side, opposite] of [['original', 'revised'], ['revised', 'original']]) {
    for (const item of part[side]) {
      if (item.scope !== null && !applies(item.scope, grade, classNumber)) {
        unresolved[side].push(item);
        continue;
      }
      const rule = item.rule;
      const key = keys(item);
      const maybeCounterpart = (other) => other.scope === null || other.hint == null ||
        (other.hint === 'requirement' || isRequirement(other.hint)) &&
        (applies(other.scope, grade, classNumber) || !other.rule);
      // A missing row is only absence when this gap has no plausible counterpart.
      if (key !== null && isRequirement(rule.field) && rule.value && !remaining[opposite].some(maybeCounterpart)) {
        for (const value of rule.value) {
          const card = side === 'original'
            ? confirm(item, null, rule.field, value, null)
            : confirm(null, item, rule.field, null, value);
          confirmed.push(card);
        }
      } else {
        relevant = true;
        unresolved[side].push(item);
      }
    }
  }
  if (relevant) {
    needsReview.push(review(unresolved.original, unresolved.revised, 'uncertain-alignment-or-meaning'));
  }
}

function alignGap(gap) {
  const left = occurrences(gap.original, (item) => item.exactKey);
  const right = occurrences(gap.revised, (item) => item.exactKey);
  const availableKey = (item) => {
    if (left.has(item.exactKey) && right.has(item.exactKey)) return null;
    if ((left.get(item.exactKey)?.length ?? 0) > 1 || (right.get(item.exactKey)?.length ?? 0) > 1) return null;
    return ruleKey(item);
  };
  const canPair = preserveSharedOrder(gap.original, gap.revised);
  // A requirement can change status when both rows identify the same item in the same scope.
  const statusKey = (item) => {
    if (availableKey(item) === null || !isRequirement(item.rule.field) || !item.rule.value) return null;
    return JSON.stringify([item.rule.label, item.scope]);
  };
  return [...partition(gap.original, gap.revised, availableKey, canPair)].flatMap((part) => {
    if (part.pair) return [part];
    const preservesOrder = preserveSharedOrder(part.original, part.revised);
    return [...partition(part.original, part.revised, statusKey, (i, j) => {
      const leftRule = part.original[i].rule;
      const rightRule = part.revised[j].rule;
      return preservesOrder(i, j) && leftRule.field !== rightRule.field
        && leftRule.value.some((item) => rightRule.value.includes(item));
    })].map((statusPart) => ({ ...statusPart, availableKey }));
  });
}

function occurrences(items, keyOf) {
  const positions = new Map();
  items.forEach((item, index) => {
    const key = keyOf(item);
    if (key === null) return;
    if (!positions.has(key)) positions.set(key, []);
    positions.get(key).push(index);
  });
  return positions;
}

// Select unique anchors that do not cross any other candidate anchor.
function anchors(original, revised, keyOf, canPair) {
  const left = occurrences(original, keyOf);
  const right = occurrences(revised, keyOf);
  const pairs = [];
  for (const [key, positions] of left) {
    const matches = right.get(key);
    if (positions.length === 1 && matches?.length === 1 && canPair(positions[0], matches[0])) {
      pairs.push([positions[0], matches[0]]);
    }
  }
  const suffixMin = new Array(pairs.length + 1).fill(Infinity);
  for (let i = pairs.length - 1; i >= 0; i--) {
    suffixMin[i] = Math.min(pairs[i][1], suffixMin[i + 1]);
  }
  let prefixMax = -1;
  return pairs.filter(([, j], i) => {
    const ordered = j > prefixMax && j < suffixMin[i + 1];
    prefixMax = Math.max(prefixMax, j);
    return ordered;
  });
}

function* partition(original, revised, keyOf, canPair) {
  let i = 0;
  let j = 0;
  for (const [a, b] of [...anchors(original, revised, keyOf, canPair), [original.length, revised.length]]) {
    if (a > i || b > j) yield { original: original.slice(i, a), revised: revised.slice(j, b) };
    if (a < original.length) yield { pair: [original[a], revised[b]] };
    i = a + 1;
    j = b + 1;
  }
}

// Shared text constrains order even when a duplicate cannot serve as an anchor.
function preserveSharedOrder(original, revised) {
  const positions = occurrences(revised, (item) => item.exactKey);
  const shared = original.map((item) => positions.get(item.exactKey));
  const before = [-1];
  const after = new Array(shared.length + 1);
  after[shared.length] = Infinity;
  for (let i = 0; i < shared.length; i++) {
    before.push(Math.max(before[i], shared[i]?.at(-1) ?? -1));
  }
  for (let i = shared.length - 1; i >= 0; i--) {
    after[i] = Math.min(after[i + 1], shared[i]?.[0] ?? Infinity);
  }
  return (i, j) => before[i] < j && j < after[i + 1];
}

function review(original, revised, reason) {
  const spans = (items) => [...new Set(items.flatMap((item) =>
    item.scope === null && item.headingEvidence ? [item.headingEvidence, item.evidence] : [item.evidence]))]
    .sort((a, b) => a.start - b.start);
  return {
    reason,
    evidence: {
      original: spans(original),
      revised: spans(revised),
    },
  };
}

export function compareNotices(originalText, revisedText, grade, classNumber) {
  const confirmed = [];
  const needsReview = [];
  const errors = {};
  for (const [name, value] of Object.entries({ originalText, revisedText })) {
    if (typeof value !== 'string' || value.length > MAX_LENGTH || !value.trim()) {
      errors[name] = 'invalid-text';
    }
  }
  if (!Number.isInteger(grade) || grade < 1 || grade > 6) errors.grade = 'invalid-grade';
  if (!Number.isSafeInteger(classNumber) || classNumber < 1) errors.classNumber = 'invalid-class';
  if (Object.keys(errors).length) return { status: 'cannot-compare', errors, confirmed, needsReview };

  const original = segment(originalText);
  const revised = segment(revisedText);
  if (!original) errors.originalText = 'segment-limit';
  if (!revised) errors.revisedText = 'segment-limit';
  if (Object.keys(errors).length) return { status: 'cannot-compare', errors, confirmed, needsReview };

  const left = describe(original);
  const right = describe(revised);
  const same = left.length === right.length && left.every((item, i) => item.exactKey === right[i].exactKey);
  if (!same) {
    const canPair = preserveSharedOrder(left, right);
    const parts = [...partition(left, right, (item) => item.exactKey, canPair)]
      .flatMap((part) => part.pair ? [] : alignGap(part));
    const gaps = parts.filter((part) => !part.pair);
    const remaining = {
      original: gaps.flatMap((part) => part.original),
      revised: gaps.flatMap((part) => part.revised),
    };
    for (const part of parts) {
      if (part.pair) {
        compareRules(...part.pair, grade, classNumber, confirmed, needsReview);
      } else {
        compareUnpaired(part, remaining, grade, classNumber, part.availableKey, confirmed, needsReview);
      }
    }
  }
  const position = ({ before, after, evidence }) => after === null && before !== null
    ? evidence.original.start : evidence.revised.start;
  confirmed.sort((a, b) => a.severity - b.severity || position(a) - position(b)
    || fieldOrder.indexOf(a.field) - fieldOrder.indexOf(b.field));
  const status = needsReview.length ? 'needs-review' : confirmed.some(({ severity }) => severity < 4) ? 'changed' : 'no-change';
  return { status, confirmed, needsReview };
}
