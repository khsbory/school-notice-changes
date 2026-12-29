import { compareReadingOrder, noticeInputError } from './engine.js';
import examples from './examples.js';
import englishExamples from './english-examples.js';
import { chooseLanguage, messages, localizePage } from './i18n.js';

const language = chooseLanguage(window.location.search, navigator.language);
const { t, count, example, loadExample, pdfLoaded } = messages(language);
localizePage(document, language, window.location.href);

const byId = (id) => document.getElementById(id);
const controls = {
  originalText: byId('originalText'),
  revisedText: byId('revisedText'),
  grade: byId('grade'),
  classNumber: byId('classNumber'),
};
const editions = { original: t('원문'), revised: t('수정본') };
const status = byId('comparison-status');
const results = byId('results');
const resultTitle = byId('result-title');
const resultBody = byId('result-body');
const skipToResults = byId('skip-to-results');
const backToInputs = byId('back-to-inputs');
const errorSummary = byId('errors');
const errorTitle = byId('error-title');
const errorList = byId('error-list');
const generalError = byId('general-error');
const form = byId('comparison');
const returnButton = element('button', t('변경 카드로 돌아가기'));
returnButton.type = 'button';

let evidenceReturn = null;
let comparisonVersion = 0;
let interactionVersion = 0;
let pending = false;
let pendingScrollX;
let pendingScrollY;

function element(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

function goTo(target) {
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start', inline: 'nearest' });
  if (pending) rememberScrollPosition();
}

function linkTo(link, target, navigate = () => goTo(target)) {
  link.href = '#' + target.id;
  link.addEventListener('click', (event) => {
    event.preventDefault();
    navigate();
  });
}

linkTo(document.querySelector('.site-skip'), byId('main'));
linkTo(skipToResults, resultTitle);
linkTo(backToInputs, byId('inputs'));

function clearReturn() {
  returnButton.remove();
  evidenceReturn = null;
}

returnButton.addEventListener('click', () => {
  const invocation = evidenceReturn;
  if (!invocation?.link.isConnected) {
    clearReturn();
    return;
  }
  const { link } = invocation;
  const disclosure = link.closest('details');
  if (disclosure) disclosure.open = true;
  goTo(link);
  // Give WebKit time to report the focus change before removing the button.
  requestAnimationFrame(() => {
    if (evidenceReturn === invocation) clearReturn();
  });
});

function clearResults() {
  clearReturn();
  results.hidden = true;
  resultTitle.hidden = true;
  resultTitle.textContent = '';
  resultBody.replaceChildren();
  skipToResults.hidden = true;
  backToInputs.hidden = true;
}

function setBusy(busy) {
  pending = busy;
  results.setAttribute('aria-busy', String(busy));
  if (busy) {
    results.removeAttribute('aria-labelledby');
    results.setAttribute('aria-label', t('비교 결과'));
    results.hidden = false;
  } else {
    results.removeAttribute('aria-label');
    results.setAttribute('aria-labelledby', resultTitle.id);
    results.hidden = resultTitle.hidden;
  }
}

function clearError(field) {
  const description = byId(field + '-error');
  controls[field].removeAttribute('aria-invalid');
  controls[field].removeAttribute('aria-describedby');
  description.textContent = '';
  description.hidden = true;
  errorList.querySelector('[data-field="' + field + '"]')?.remove();
  errorList.hidden = !errorList.childElementCount;
  errorSummary.hidden = errorList.hidden && generalError.hidden;
}

function inputError(field) {
  const control = controls[field];
  if (field === 'grade') return /^[0-6]$/.test(control.value) ? undefined : 'invalid-grade';
  if (field === 'classNumber') {
    const value = control.valueAsNumber;
    return Number.isSafeInteger(value) && value >= 1 ? undefined : 'invalid-class';
  }
  return noticeInputError(control.value);
}

function recheckError(field) {
  if (!controls[field].hasAttribute('aria-invalid')) return;
  const error = inputError(field);
  if (error) showFieldError(field, error);
  else clearError(field);
}

function errorMessage(field, code) {
  if (code === 'segment-limit') return t('문장이나 구간이 너무 많거나 너무 깁니다.');
  if (field === 'grade') return t('1학년부터 6학년 중에서 선택해 주세요.');
  if (field === 'classNumber') return t('반을 입력해 주세요. 반은 1 이상의 정수입니다.');
  return t('글을 입력해 주세요. 두 판은 각각 24,000자까지 입력할 수 있습니다.');
}

function showFieldError(field, code) {
  const control = controls[field];
  const description = byId(field + '-error');
  const message = errorMessage(field, code);
  let link = errorList.querySelector('[data-field="' + field + '"] a');
  if (!link) {
    description.hidden = false;
    control.setAttribute('aria-invalid', 'true');
    control.setAttribute('aria-describedby', description.id);
    link = element('a');
    linkTo(link, control);
    const item = element('li');
    item.dataset.field = field;
    item.append(link);
    errorList.append(item);
  }
  if (description.textContent !== message) {
    description.textContent = message;
    link.textContent = control.labels[0].textContent + ': ' + message;
  }
}

function showErrors(errors, mayFocus) {
  generalError.hidden = Boolean(errors);
  for (const [field, code] of Object.entries(errors ?? {})) showFieldError(field, code);
  errorList.hidden = !errorList.childElementCount;
  errorSummary.hidden = false;
  if (mayFocus) goTo(errorTitle);
}

function inputsChanged(fieldsChanged) {
  for (const field of fieldsChanged) recheckError(field);
  if (resultTitle.hidden && !pending) return;
  comparisonVersion++;
  clearResults();
  setBusy(false);
  status.textContent = t('다시 비교해 주세요');
}

for (const [field, control] of Object.entries(controls)) {
  control.addEventListener('input', () => inputsChanged([field]));
}

const cancelPdfImport = {};
for (const field of ['originalText', 'revisedText']) {
  const control = controls[field];
  const button = byId(field + '-pdf-button');
  const picker = byId(field + '-pdf-file');
  const announcement = byId(field + '-pdf-status');
  let current;
  const cancel = () => {
    current?.abort();
    current = undefined;
    announcement.textContent = '';
  };
  cancelPdfImport[field] = cancel;
  control.addEventListener('input', cancel);
  button.addEventListener('click', () => {
    cancel();
    picker.click();
  });
  picker.addEventListener('change', async () => {
    const file = picker.files[0];
    picker.value = '';
    cancel();
    if (!file) return;
    recordInteraction();
    const interaction = interactionVersion;
    const initialFocus = document.activeElement;
    const request = new AbortController();
    current = request;
    const priorText = control.value;
    try {
      const { readPdf } = await import('./pdf-import.js');
      const { pages, text } = await readPdf(file, request.signal);
      if (current !== request || control.value !== priorText) return;
      control.value = text;
      inputsChanged([field]);
      announcement.textContent = pdfLoaded(pages, text.length);
    } catch {
      if (current !== request || control.value !== priorText) return;
      announcement.textContent = t('이 PDF에서 글자를 읽지 못했습니다. 글을 복사해 붙여 넣어 주세요');
      if (interaction === interactionVersion && document.activeElement === initialFocus &&
          (initialFocus === button || initialFocus === control)) goTo(control);
    } finally {
      if (current === request) current = undefined;
    }
  });
  button.disabled = false;
}

(language === 'en' ? englishExamples : examples).forEach(([original, revised], index) => {
  const name = example(index + 1);
  const button = element('button', name);
  button.type = 'button';
  button.setAttribute('aria-label', loadExample(index + 1));
  button.addEventListener('click', () => {
    const values = { originalText: original, revisedText: revised };
    for (const field of Object.keys(values)) cancelPdfImport[field]();
    const changed = Object.keys(values).filter((field) => controls[field].value !== values[field]);
    if (!changed.length) return;
    for (const field of changed) controls[field].value = values[field];
    inputsChanged(changed);
  });
  byId('examples').append(button);
});

function renderEvidence(span) {
  const text = element('p');
  text.className = 'source-text';
  const changed = [];
  let cursor = 0;
  for (const { start, end } of span.highlights) {
    const from = start - span.start;
    const to = end - span.start;
    const value = span.text.slice(from, to);
    text.append(span.text.slice(cursor, from), element('mark', value));
    changed.push(value);
    cursor = to;
  }
  text.append(span.text.slice(cursor));
  const cue = changed.length ? element('span', t('바뀜: ') + changed.join(', ')) : null;
  return { text, cue };
}

function evidenceLink(side, span, label, targets) {
  const id = 'evidence-' + comparisonVersion + '-' + side + '-' + span.start + '-' + span.end;
  if (!targets[side].has(id)) {
    const { text: target, cue } = renderEvidence(span);
    target.id = id;
    target.tabIndex = -1;
    if (cue) {
      cue.id = id + '-description';
      cue.hidden = true;
      target.setAttribute('aria-describedby', cue.id);
    }
    targets[side].set(id, { target, cue, start: span.start, end: span.end });
  }
  const { target } = targets[side].get(id);
  const link = element('a', editions[side] + ' ' + label);
  linkTo(link, target, () => {
    clearReturn();
    evidenceReturn = { link };
    target.after(returnButton);
    goTo(target);
  });
  return link;
}

function sentenceCard(card, index, targets) {
  const item = element('li');
  item.setAttribute('data-tier', String(card.tier));
  item.setAttribute('data-conditional', String(card.conditional));
  item.setAttribute('data-audience-unspecified', String(card.audienceUnspecified));
  const heading = element('h4', t('바뀐 문장 묶음') + ' ' + (index + 1));
  heading.tabIndex = -1;
  item.append(heading);
  if (card.conditional) item.append(element('p', t('조건 있음')));
  if (card.audienceUnspecified) {
    if ('mentionsSelectedAudience' in card) item.append(element('p', t('누구를 위한 내용인지 확인되지 않음')));
    else if (card.tier === 2) item.append(element('p', t('대상이 적혀 있지 않음')));
  }
  for (const [side, title] of Object.entries(editions)) {
    const edition = element('div');
    edition.className = 'card-edition';
    edition.append(element('p', title));
    const spans = card[side];
    if (!spans.length) edition.append(element('p', t('해당 판에 대응 문장 없음')));
    spans.forEach((span, index) => {
      const { text, cue } = renderEvidence(span);
      edition.append(text);
      if (cue) {
        cue.className = 'speech-cue';
        edition.append(cue);
      }
      const label = spans.length > 1 ? t('근거 문장') + ' ' + (index + 1) : t('근거 문장');
      edition.append(evidenceLink(side, span, label, targets));
    });
    item.append(edition);
  }
  return item;
}

function addSources(container, targets, otherGrades = false) {
  if (!targets.original.size && !targets.revised.size) return;
  const sources = element('div');
  sources.className = 'sources';
  const sourceTitles = otherGrades
    ? { original: t('다른 학년 원래 공지'), revised: t('다른 학년 수정 공지') }
    : editions;
  for (const [side, label] of Object.entries(sourceTitles)) {
    const region = element('section');
    const heading = element(otherGrades ? 'h4' : 'h3', label);
    heading.id = (otherGrades ? 'other-source-title-' : 'source-title-') + side;
    region.setAttribute('aria-labelledby', heading.id);
    region.append(heading);
    const paragraphs = [...targets[side].values()].sort((a, b) => a.start - b.start || a.end - b.end);
    if (!paragraphs.length) region.append(element('p', t('표시할 근거 없음')));
    for (const { target, cue } of paragraphs) {
      const excerpt = element('div');
      excerpt.append(target);
      if (cue) excerpt.append(cue);
      region.append(excerpt);
    }
    sources.append(region);
  }
  container.append(sources);
}

function addCardList(group, cards, offset, targets) {
  if (cards.length) {
    const list = element('ul');
    list.append(...cards.map((card, index) => sentenceCard(card, offset + index, targets)));
    group.append(list);
  }
}

function addEmptyFirstTier(group, foldedOnly) {
  group.append(element('h3', t('우리 아이 학년·반으로 확인된 변경 없음')),
    element('p', t(foldedOnly
      ? '해당하는 변경이 없다는 뜻은 아닙니다. 아래의 다른 학년 변경을 펼쳐 확인해 주세요.'
      : '해당하는 변경이 없다는 뜻은 아닙니다. 아래 변경도 확인해 주세요.')));
}

function addDefaultGroups(cards, targets) {
  let offset = 0;
  const groups = ['우리 아이 학년·반 변경', '전교 공통 및 기타 변경'];
  groups.forEach((rawLabel, index) => {
    const tierCards = cards.filter((card) => card.tier === index + 1);
    const group = element('div');
    group.className = 'change-group';
    if (index === 0 && !tierCards.length) {
      addEmptyFirstTier(group, false);
    } else {
      group.append(element('h3', count(rawLabel, tierCards.length)));
    }
    addCardList(group, tierCards, offset, targets);
    offset += tierCards.length;
    resultBody.append(group);
  });
}

function addEnglishGroups(cards, targets) {
  const firstOther = cards.findIndex((card) => !card.mentionsSelectedAudience);
  const split = firstOther === -1 ? cards.length : firstOther;
  const first = cards.slice(0, split);
  const other = cards.slice(split);
  const group = element('div');
  group.className = 'change-group';
  if (first.length) {
    group.append(element('h3', count('선택한 학년·반을 언급하는 변경', first.length)),
      element('p', t('다른 학생에 관한 내용도 있을 수 있으므로 카드 전체를 확인해 주세요.')));
    addCardList(group, first, 0, targets);
  } else {
    group.append(element('h3', t('선택한 학년·반을 언급하는 변경 문장이 없습니다')),
      element('p', t(other.length
        ? '우리 아이에게 해당하는 변경이 없다는 뜻은 아닙니다. 아래의 기타 변경을 확인해 주세요.'
        : '우리 아이에게 해당하는 변경이 없다는 뜻은 아닙니다. 아래의 다른 학년 변경을 확인해 주세요.')));
  }
  resultBody.append(group);
  if (other.length) {
    const otherGroup = element('div');
    otherGroup.className = 'change-group';
    otherGroup.append(element('h3', count('확인할 기타 변경', other.length)),
      element('p', t('전교 공통 변경과 앱이 대상을 확인하지 못한 변경이 포함됩니다. 우리 아이에게 해당하는 내용도 있을 수 있습니다.')));
    addCardList(otherGroup, other, split, targets);
    resultBody.append(otherGroup);
  }
}

function addOtherGrades(cards, offset) {
  const targets = { original: new Map(), revised: new Map() };
  const details = element('details');
  details.className = 'change-group';
  const summary = element('summary');
  const label = count('다른 학년 변경', cards.length);
  summary.append(element('h3', label));
  details.append(summary);
  addCardList(details, cards, offset, targets);
  addSources(details, targets, true);
  details.addEventListener('toggle', () => {
    if (!details.open && evidenceReturn && details.contains(evidenceReturn.link)) {
      const active = document.activeElement;
      // If closing hid the evidence or return button, resume on the summary.
      if (active === document.body || (details.contains(active) && active !== summary)) goTo(summary);
      clearReturn();
    }
  });
  resultBody.append(details);
}

function showResults({ defaultCards, otherGradeCards }) {
  resultTitle.textContent = count('바뀐 문장 묶음', defaultCards.length + otherGradeCards.length);
  const targets = { original: new Map(), revised: new Map() };
  const firstCard = defaultCards[0] ?? otherGradeCards[0];
  if (firstCard && 'mentionsSelectedAudience' in firstCard) {
    addEnglishGroups(defaultCards, targets);
  } else if (defaultCards.length) {
    addDefaultGroups(defaultCards, targets);
  } else if (otherGradeCards.length) {
    const group = element('div');
    group.className = 'change-group';
    addEmptyFirstTier(group, true);
    resultBody.append(group);
  } else {
    resultBody.append(element('p', t('바뀐 문장을 찾지 못했습니다.')));
  }
  if (otherGradeCards.length) addOtherGrades(otherGradeCards, defaultCards.length);
  addSources(resultBody, targets);
  resultTitle.hidden = false;
  skipToResults.hidden = false;
  backToInputs.hidden = false;
}

function recordInteraction() {
  interactionVersion++;
}

function rememberScrollPosition() {
  pendingScrollX = window.scrollX;
  pendingScrollY = window.scrollY;
}

function viewportMoved() {
  return window.scrollX !== pendingScrollX || window.scrollY !== pendingScrollY;
}

for (const eventType of ['keydown', 'pointerdown', 'click', 'focusin']) {
  document.addEventListener(eventType, recordInteraction, true);
}
for (const eventType of ['wheel', 'touchmove']) {
  document.addEventListener(eventType, recordInteraction, { capture: true, passive: true });
}
document.addEventListener('scroll', () => {
  if (pending && viewportMoved()) recordInteraction();
}, { passive: true });
window.addEventListener('blur', recordInteraction);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const version = ++comparisonVersion;
  const interaction = interactionVersion;
  clearResults();
  setBusy(true);
  status.textContent = t('비교 중');
  rememberScrollPosition();

  const errors = {};
  for (const field of Object.keys(controls)) {
    const error = inputError(field);
    if (error) errors[field] = error;
  }
  const invalid = Object.keys(errors).length > 0;
  let result;
  if (!invalid) {
    try {
      const comparison = compareReadingOrder(
        controls.originalText.value,
        controls.revisedText.value,
        Number(controls.grade.value),
        controls.classNumber.valueAsNumber,
      );
      result = typeof comparison?.then === 'function' ? await comparison : comparison;
    } catch {
      // A comparison failure uses the general error description below.
    }
  }

  if (version !== comparisonVersion) return;
  const mayFocus = interaction === interactionVersion && !viewportMoved();
  if (!result) {
    setBusy(false);
    status.textContent = '';
    showErrors(invalid ? errors : null, mayFocus);
  } else {
    generalError.hidden = true;
    for (const field of Object.keys(controls)) clearError(field);
    showResults(result);
    setBusy(false);
    status.textContent = '';
    if (mayFocus) goTo(resultTitle);
  }
});

form.querySelector('button[type="submit"]').disabled = false;
