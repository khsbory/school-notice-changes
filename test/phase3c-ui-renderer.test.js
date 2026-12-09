import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import * as engine from '../src/changed-sentences.js';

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

function render(original, revised) {
  const elements = new Map();
  const byId = (id) => {
    if (!elements.has(id)) elements.set(id, Object.assign(new Element('div'), { id }));
    return elements.get(id);
  };
  const form = byId('comparison');
  form.querySelector = () => new Element('button');
  byId('originalText').value = original;
  byId('revisedText').value = revised;
  byId('grade').value = '2';
  byId('classNumber').valueAsNumber = 1;
  const source = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8')
    .replace("from './engine.js'", '= engine').replace("import {", 'const {')
    .replace("import examples from './examples.js';", 'const examples = [];');
  runInNewContext(source, {
    engine,
    window: { addEventListener() {}, scrollX: 0, scrollY: 0 },
    document: {
      getElementById: byId,
      querySelector: () => new Element('a'),
      createElement: (tag) => new Element(tag),
      addEventListener() {},
    },
  });
  return { byId, submit: () => form.events.get('submit')({ preventDefault() {} }) };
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
  assert.equal(other.children[0].textContent, '다른 학년 변경 1개, 펼치기');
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
  assert.equal(body.children[0].textContent, '기본으로 표시할 변경이 없습니다.');
  const [details] = descendants(body, 'details');
  details.open = true;
  byId('classNumber').events.get('input')();
  assert.equal(body.childElementCount, 0);
  await submit();
  assert.ok(!descendants(body, 'details')[0].open);
});
