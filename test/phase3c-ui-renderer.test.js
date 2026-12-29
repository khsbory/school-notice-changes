import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import * as engine from '../src/comparison.js';
import { messages, chooseLanguage, localizePage } from '../web/i18n.js';

// Exercise the submit and input handlers offline. Browser tests cover native
// layout, focus, and the accessibility tree.
class Element {
  constructor(tag, text = '') {
    this.tag = tag;
    this.text = text;
    this.children = [];
    this.attributes = new Map();
    this.events = new Map();
  }

  set textContent(value) { this.replaceChildren(); this.text = value; }
  get textContent() { return this.text + this.children.map((child) => child.textContent).join(''); }
  get childElementCount() { return this.children.length; }
  append(...children) {
    this.children.push(...children.map((child) => typeof child === 'string' ? new Element('#text', child) : child));
  }
  replaceChildren() { this.children = []; }
  setAttribute(key, value) { this.attributes.set(key, value); }
  removeAttribute(key) { this.attributes.delete(key); }
  hasAttribute(key) { return this.attributes.has(key); }
  addEventListener(event, handler) { this.events.set(event, handler); }
  querySelector() { return null; }
  remove() {}
  focus() {}
  scrollIntoView() {}
}

function descendants(element, tag) {
  return element.children.flatMap((child) => [
    ...(child.tag === tag ? [child] : []), ...descendants(child, tag),
  ]);
}

test('localization preserves the nested footer language link in both languages', () => {
  for (const language of ['en', 'ko']) {
    const privacy = new Element('p', '입력한 공지는 이 페이지의 브라우저 메모리에서만 비교합니다.');
    const wrapper = new Element('p');
    const link = new Element('a', 'English');
    wrapper.append(link);
    const firstOption = new Element('option', '선택');
    firstOption.after = (option) => { firstOption.nextSibling = option; };
    const document = {
      documentElement: {}, title: '다시 읽지 않는 가정통신문',
      querySelectorAll: () => [privacy, wrapper, firstOption],
      createElement: (tag) => new Element(tag),
      getElementById: (id) => id === 'grade' ? { options: [firstOption] } : wrapper.children[0] ?? null,
    };
    localizePage(document, language, 'https://example.test/?lang=' + language + '&keep=1');
    const other = language === 'en' ? 'ko' : 'en';
    assert.equal(wrapper.children[0], link);
    assert.equal(link.href, 'https://example.test/?lang=' + other + '&keep=1');
    assert.equal(link.lang, other);
    assert.equal(link.hreflang, other);
    assert.equal(link.textContent, other === 'ko' ? '한국어' : 'English');
    assert.equal(privacy.textContent, messages(language).t('입력한 공지는 이 페이지의 브라우저 메모리에서만 비교합니다.'));
    assert.equal(firstOption.nextSibling.value, '0');
    assert.equal(firstOption.nextSibling.textContent, messages(language).kindergarten);
  }
});

function render(original, revised, language = 'ko', grade = 2) {
  const elements = new Map();
  const frames = [];
  const actions = [];
  const document = {
    getElementById: (id) => byId(id),
    querySelector: () => new Element('a'),
    createElement(tag) {
      const node = new Element(tag);
      node.focus = () => {
        document.activeElement = node;
        actions.push(['focus', node]);
      };
      node.remove = () => {
        if (!node.isConnected) return;
        actions.push(['remove', node, document.activeElement]);
        node.isConnected = false;
      };
      node.after = (sibling) => {
        node.nextSibling = sibling;
        sibling.isConnected = true;
      };
      node.closest = () => node.disclosure;
      node.isConnected = true;
      return node;
    },
    addEventListener() {},
  };
  const byId = (id) => {
    if (!elements.has(id)) elements.set(id, Object.assign(new Element('div'), { id }));
    return elements.get(id);
  };
  const form = byId('comparison');
  form.querySelector = () => new Element('button');
  byId('originalText').value = original;
  byId('revisedText').value = revised;
  byId('grade').value = String(grade);
  byId('classNumber').valueAsNumber = 1;
  const source = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8')
    .replace("from './engine.js'", '= engine').replace("import {", 'const {')
    .replace("import examples from './examples.js';", 'const examples = [];')
    .replace("import englishExamples from './english-examples.js';", 'const englishExamples = [];')
    .replace("import { chooseLanguage, messages, localizePage } from './i18n.js';", '')
    .replace('localizePage(document, language, window.location.href);', '');
  runInNewContext(source, {
    engine, messages, chooseLanguage, navigator: { language: 'ko' },
    window: { location: { search: '?lang=' + language }, addEventListener() {}, scrollX: 0, scrollY: 0 },
    document,
    requestAnimationFrame: (callback) => frames.push(callback),
  });
  return { byId, document, actions, frames, submit: () => form.events.get('submit')({ preventDefault() {} }) };
}

const notice = (n) => [
  `5학년은 🧤 장갑을 ${n}켤레 받습니다.`,
  '준비물 안내.',
  `비가 오면 표찰은  ${n}장입니다.`,
  `2학년 1반은 실을 ${n}개 받습니다.`,
  `전교생은 상자를 ${n}개 받습니다.`,
].join('\n\n');

test('submit renders every tier in order with distinct audience provenance and exact evidence', async () => {
  const { byId, submit } = render(notice(2), notice(3));
  await submit();
  assert.equal(byId('result-title').textContent, '바뀐 문장 묶음 4개');
  const [first, next, other] = byId('result-body').children;
  assert.equal(first.children[0].textContent, '우리 아이 학년·반 변경 1개');
  assert.equal(next.children[0].textContent, '전교 공통 및 기타 변경 2개');
  assert.equal(other.tag, 'details');
  assert.equal(other.children[0].tag, 'summary');
  assert.equal(other.children[0].textContent, '다른 학년 변경 1개');
  assert.ok(!other.open && !other.hasAttribute('open'));
  assert.ok(!other.hasAttribute('aria-hidden') && !other.hidden);
  const cards = [first, next, other].flatMap((group) => descendants(group, 'li'));
  assert.deepEqual(cards.map((card) => descendants(card, 'h4')[0].textContent),
    [1, 2, 3, 4].map((n) => '바뀐 문장 묶음 ' + n));
  const rows = cards.map((card) => descendants(card, 'p').filter((p) => p.className === 'source-text'));
  assert.deepEqual(rows.map((pair) => pair.map((row) => row.textContent)), [
    ['2학년 1반은 실을 2개 받습니다.', '2학년 1반은 실을 3개 받습니다.'],
    ['전교생은 상자를 2개 받습니다.', '전교생은 상자를 3개 받습니다.'],
    ['비가 오면 표찰은  2장입니다.', '비가 오면 표찰은  3장입니다.'],
    ['5학년은 🧤 장갑을 2켤레 받습니다.', '5학년은 🧤 장갑을 3켤레 받습니다.'],
  ]);
  assert.match(cards[2].textContent, /조건 있음.*대상이 적혀 있지 않음/u);
  for (const index of [0, 1, 3]) assert.doesNotMatch(cards[index].textContent, /대상이 적혀 있지 않음/u);
  assert.deepEqual(descendants(rows[3][1], 'mark').map((mark) => mark.textContent), ['3']);
  for (const [side, text] of [['original', notice(2)], ['revised', notice(3)]]) {
    const row = rows[3][side === 'original' ? 0 : 1].textContent;
    const start = text.indexOf(row);
    const id = `evidence-1-${side}-${start}-${start + row.length}`;
    assert.ok(descendants(cards[3], 'a').some((link) => link.href === '#' + id));
    assert.equal(descendants(other, 'p').find((target) => target.id === id).textContent, row);
  }
});

test('default and other-grade source sections have distinct heading labels', async () => {
  const { byId, submit } = render(notice(2), notice(3));
  await submit();
  const body = byId('result-body');
  const regions = descendants(body, 'section');
  for (const region of regions) {
    assert.ok(!region.hasAttribute('aria-hidden'));
    assert.ok(region.children[0].id);
    assert.equal(region.attributes.get('aria-labelledby'), region.children[0].id);
  }
  assert.deepEqual(regions.map(({ children: [heading] }) => [heading.tag, heading.textContent]), [
    ['h4', '다른 학년 원래 공지'],
    ['h4', '다른 학년 수정 공지'],
    ['h3', '원문'],
    ['h3', '수정본'],
  ]);
});

test('an only-other-grade comparison serializes a disclosure and clears it on input', async () => {
  const { byId, submit } = render('5학년은 강당에서 모입니다.', '5학년은 도서관에서 모입니다.');
  await submit();
  const body = byId('result-body');
  assert.equal(byId('result-title').textContent, '바뀐 문장 묶음 1개');
  assert.deepEqual(body.children[0].children.map(node => node.tag), ['h3', 'p']);
  const [details] = descendants(body, 'details');
  details.open = true;
  byId('classNumber').events.get('input')();
  assert.equal(body.childElementCount, 0);
  await submit();
  assert.ok(!descendants(body, 'details')[0].open);
});

test('return focuses the invoking link synchronously and removes the button after focus', async () => {
  const { byId, document, actions, frames, submit } = render(notice(2), notice(3));
  await submit();
  const body = byId('result-body');
  const [details] = descendants(body, 'details');
  const activate = (node) => node.events.get('click')({ preventDefault() {} });
  const openEvidence = (link) => {
    activate(link);
    const target = descendants(body, 'p').find(({ id }) => '#' + id === link.href);
    assert.equal(document.activeElement, target);
    target.nextSibling.focus();
    return target.nextSibling;
  };
  for (const group of [body.children[0], details]) {
    const card = descendants(group, 'li')[0];
    const link = descendants(card, 'a').at(-1);
    if (group === details) {
      details.open = true;
      link.disclosure = details;
    }
    const button = openEvidence(link);
    if (group === details) details.open = false;
    activate(button);
    assert.equal(document.activeElement, link);
    assert.equal(button.isConnected, true);
    if (group === details) assert.equal(details.open, true);
    frames.shift()();
    assert.equal(button.isConnected, false);
    assert.deepEqual(actions.slice(-2), [['focus', link], ['remove', button, link]]);
  }

  const [link, nextLink] = descendants(details, 'a');
  const button = openEvidence(link);
  activate(button);
  openEvidence(nextLink);
  frames.shift()();
  assert.equal(button.isConnected, true);
  byId('classNumber').events.get('input')();
  assert.equal(button.isConnected, false);
});

const phase4Copy = {
  en: {
    first: 'Changes that mention your grade or class (3)',
    help: 'Some details may be about other students, so check the whole card.',
    other: 'Other changes to check (2)',
    otherHelp: 'These include schoolwide changes and changes where the app could not tell who they are for. Some may apply to your child.',
    empty: 'No changed sentence mentions your grade or class',
    emptyHelp: 'This does not mean nothing changed for your child. Check the other changes below.',
    foldedHelp: 'This does not mean nothing changed for your child. Check the changes for other grades below.',
    uncertain: 'Not confirmed who this is for',
    unchanged: 'No changed sentences found.',
  },
  ko: {
    first: '선택한 학년·반을 언급하는 변경 3개',
    help: '다른 학생에 관한 내용도 있을 수 있으므로 카드 전체를 확인해 주세요.',
    other: '확인할 기타 변경 2개',
    otherHelp: '전교 공통 변경과 앱이 대상을 확인하지 못한 변경이 포함됩니다. 우리 아이에게 해당하는 내용도 있을 수 있습니다.',
    empty: '선택한 학년·반을 언급하는 변경 문장이 없습니다',
    emptyHelp: '우리 아이에게 해당하는 변경이 없다는 뜻은 아닙니다. 아래의 기타 변경을 확인해 주세요.',
    foldedHelp: '우리 아이에게 해당하는 변경이 없다는 뜻은 아닙니다. 아래의 다른 학년 변경을 확인해 주세요.',
    uncertain: '누구를 위한 내용인지 확인되지 않음',
    unchanged: '바뀐 문장을 찾지 못했습니다.',
  },
};

const lunch = (n) => [
  `Grade 6 students must bring ${n} pencils.`,
  `Bring ${n} napkins.`,
  `Grade 4 students must bring ${n} forks.`,
  `Grades 4 and 5 students must bring ${n} cups.`,
  `Grade 4 lunch is at ${n} and Grade 5 lunch is later.`,
  `Grade 3 lunch is at ${n}.`,
].join('\n');

test('English bucket markers cover every card and preserve the existing ordering', () => {
  const { defaultCards, otherGradeCards } = engine.compareReadingOrder(lunch(2), lunch(3), 4, 1);
  assert.deepEqual(defaultCards.map(card => card.original[0].text), [
    'Grade 4 students must bring 2 forks.', 'Grades 4 and 5 students must bring 2 cups.',
    'Grade 4 lunch is at 2 and Grade 5 lunch is later.', 'Bring 2 napkins.', 'Grade 3 lunch is at 2.',
  ]);
  assert.deepEqual(defaultCards.map(card => card.mentionsSelectedAudience), [true, true, true, false, false]);
  assert.deepEqual(otherGradeCards.map(card => card.mentionsSelectedAudience), [false]);
  assert.ok(engine.compareReadingOrder(notice(2), notice(3), 2, 1).defaultCards.every(card => !('mentionsSelectedAudience' in card)));
});

for (const [language, copy] of Object.entries(phase4Copy)) {
  test(`English mixed lunch groups and standalone help in ${language}`, async () => {
    const { byId, submit } = render(lunch(2), lunch(3), language, 4);
    await submit();
    const body = byId('result-body');
    const [first, other, folded] = body.children;
    for (const [group, heading, help] of [[first, copy.first, copy.help], [other, copy.other, copy.otherHelp]]) {
      assert.deepEqual(group.children.slice(0, 3).map(node => node.tag), ['h3', 'p', 'ul']);
      assert.equal(group.children[0].textContent, heading);
      assert.equal(group.children[1].textContent, help);
      assert.equal(group.children[1].attributes.size, 0);
      assert.equal(descendants(body, 'p').filter(node => node.textContent === help).length, 1);
      assert.ok(!group.children[0].hasAttribute('aria-describedby'));
    }
    assert.equal(folded.tag, 'details');
    assert.ok(!folded.open);
    const cards = [first, other, folded].flatMap(group => descendants(group, 'li'));
    assert.deepEqual(cards.map(card => descendants(card, 'p').filter(node => node.textContent === copy.uncertain).length), [0, 0, 1, 1, 1, 0]);
    const expected = engine.compareReadingOrder(lunch(2), lunch(3), 4, 1);
    assert.deepEqual(cards.map(card => descendants(card, 'p').filter(node => node.className === 'source-text').map(node => node.textContent)),
      [...expected.defaultCards, ...expected.otherGradeCards].map(card => [...card.original, ...card.revised].map(span => span.text)));
  });

  test(`English empty groups in ${language}`, async () => {
    for (const [before, after, kind] of [
      ['Bring two napkins.', 'Bring three napkins.', 'general'],
      ['Grade 6 students must bring two pencils.', 'Grade 6 students must bring three pencils.', 'folded'],
      ['Bring two napkins.', 'Bring two napkins.', 'unchanged'],
    ]) {
      const { byId, submit } = render(before, after, language, 4);
      await submit();
      const body = byId('result-body');
      if (kind === 'unchanged') {
        assert.deepEqual(body.children.map(node => [node.tag, node.textContent]), [['p', copy.unchanged]]);
        continue;
      }
      const first = body.children[0];
      assert.deepEqual(first.children.map(node => [node.tag, node.textContent]), [
        ['h3', copy.empty], ['p', kind === 'general' ? copy.emptyHelp : copy.foldedHelp],
      ]);
      assert.equal(descendants(body, 'details').length, Number(kind === 'folded'));
      if (kind === 'general') {
        assert.equal(body.children[1].children[1].textContent, copy.otherHelp);
        assert.equal(descendants(body.children[1], 'li').length, 1);
      } else {
        assert.equal(body.children[1].tag, 'details');
        assert.equal(descendants(body.children[1], 'li').length, 1);
        assert.ok(!body.children[1].open);
      }
    }
  });

  test(`English selected-only changes have no empty other group in ${language}`, async () => {
    const { byId, submit } = render('Grade 4 students must bring two forks.', 'Grade 4 students must bring three forks.', language, 4);
    await submit();
    const body = byId('result-body');
    const [first] = body.children;
    assert.equal(first.children[1].textContent, copy.help);
    assert.equal(descendants(first, 'li').length, 1);
    assert.equal(body.children.filter(node => node.className === 'change-group').length, 1);
    assert.equal(descendants(body, 'details').length, 0);
    assert.equal(descendants(body, 'p').filter(node => node.textContent === copy.otherHelp).length, 0);
  });
}

test('Korean notices keep Korean-engine headings and labels with English UI', async () => {
  const { byId, submit } = render(notice(2), notice(3), 'en');
  await submit();
  const [first, other] = byId('result-body').children;
  assert.equal(first.children[0].textContent, 'Changes for your child’s grade and class (1)');
  assert.equal(other.children[0].textContent, 'Schoolwide and other changes (2)');
  assert.deepEqual(first.children.map(node => node.tag), ['h3', 'ul']);
  assert.deepEqual(other.children.map(node => node.tag), ['h3', 'ul']);
  assert.match(other.textContent, /Audience unspecified/);
  assert.doesNotMatch(other.textContent, /Not confirmed who this is for/);
});

const phase5Copy = {
  ko: {
    heading: '우리 아이 학년·반으로 확인된 변경 없음',
    general: '해당하는 변경이 없다는 뜻은 아닙니다. 아래 변경도 확인해 주세요.',
    folded: '해당하는 변경이 없다는 뜻은 아닙니다. 아래의 다른 학년 변경을 펼쳐 확인해 주세요.',
    other: '전교 공통 및 기타 변경 1개',
    disclosure: '다른 학년 변경 1개',
    selected: '우리 아이 학년·반 변경 1개',
    emptyOther: '전교 공통 및 기타 변경 0개',
    unchanged: '바뀐 문장을 찾지 못했습니다.',
  },
  en: {
    heading: 'No change confirmed for your grade or class',
    general: 'This does not mean nothing changed for your child. Check the changes below.',
    folded: 'This does not mean nothing changed for your child. Expand the changes for other grades below and check them.',
    other: 'Schoolwide and other changes (1)',
    disclosure: 'Changes for other grades (1)',
    selected: 'Changes for your child’s grade and class (1)',
    emptyOther: 'Schoolwide and other changes (0)',
    unchanged: 'No changed sentences found.',
  },
};

for (const [language, copy] of Object.entries(phase5Copy)) {
  for (const [kind, audience] of [['general', '전교생'], ['folded', '5학년']]) {
    test(`Phase 5 Korean empty first group with ${kind} changes in ${language}`, async () => {
      const before = `${audience}은 강당에서 모입니다.`;
      const after = `${audience}은 도서관에서 모입니다.`;
      const { byId, submit } = render(before, after, language);
      await submit();
      const body = byId('result-body');
      const [first, next] = body.children;
      assert.deepEqual(first.children.map(node => [node.tag, node.textContent]), [
        ['h3', copy.heading], ['p', copy[kind]],
      ]);
      assert.equal(first.children[1].attributes.size, 0);
      assert.equal(descendants(body, 'p').filter(node => node.textContent === copy[kind]).length, 1);
      assert.equal(descendants(body, 'details').length, Number(kind === 'folded'));
      if (kind === 'folded') {
        assert.equal(next.tag, 'details');
        assert.equal(next.children[0].textContent, copy.disclosure);
        assert.ok(!next.open && !next.hasAttribute('open'));
      } else {
        assert.equal(next.children[0].textContent, copy.other);
      }
      assert.equal(descendants(next, 'li').length, 1);
      assert.deepEqual(descendants(next, 'li').flatMap(card => descendants(card, 'p')
        .filter(node => node.className === 'source-text').map(node => node.textContent)), [before, after]);
    });
  }

  test(`Phase 5 Korean selected-only and unchanged controls in ${language}`, async () => {
    const before = '2학년 1반은 강당에서 모입니다.';
    const after = '2학년 1반은 도서관에서 모입니다.';
    const selected = render(before, after, language);
    await selected.submit();
    const [first, other] = selected.byId('result-body').children;
    assert.deepEqual(first.children.map(node => node.tag), ['h3', 'ul']);
    assert.equal(first.children[0].textContent, copy.selected);
    assert.deepEqual(other.children.map(node => [node.tag, node.textContent]), [['h3', copy.emptyOther]]);
    const unchanged = render(before, before, language);
    await unchanged.submit();
    assert.deepEqual(unchanged.byId('result-body').children.map(node => [node.tag, node.textContent]), [['p', copy.unchanged]]);
  });
}

test('English landing intro uses mention wording and Korean intro stays intact', () => {
  const intro = '원래 공지와 수정 공지를 붙여 넣으면, 우리 아이 학년·반 변경부터 볼 수 있습니다. 전교 공통 및 기타 변경이 이어지며, 다른 학년 변경은 펼쳐서 볼 수 있습니다.';
  assert.equal(messages('en').t(intro), 'Paste the original and revised notices to see changes that mention your child’s grade or class first. Schoolwide and other changes follow. Expand changes for other grades to read them.');
  assert.equal(messages('ko').t(intro), intro);
});
