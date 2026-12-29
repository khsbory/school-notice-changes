import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {compareReadingOrder as previous} from '../evaluation/sealed/en/engines/B/src/comparison.js';
import {compareReadingOrder as current} from '../src/comparison.js';

const read = name => JSON.parse(readFileSync(new URL(`../evaluation/sealed/en/${name}`, import.meta.url), 'utf8'));
const numbers = {first:1,second:2,third:3,fourth:4,fifth:5,sixth:6};
function spansForPair(pair, side) {
  if (typeof pair[side]==='string') {
    const text=pair[side];
    let pos=0;
    const headings=[];
    for(const line of text.split('\n')){
      if (/^(?:grades?\b|[1-6](?:st|nd|rd|th)[ -]+grade\b|(?:first|second|third|fourth|fifth|sixth)[ -]+grade\b|K\s*[-–—]|kindergarten\b|(?:class|room)\s+\d+\b)/i.test(line.trim()) && !/[.!?]$/.test(line.trim())) headings.push({at:pos, text:line});
      pos+=line.length+1;
    }
    return {text,headings};
  }
  let text='';const headings=[];const h=new Set(pair[side+'_headings']);
  pair[side].forEach((s,i)=>{if(i)text+=h.has(i)||h.has(i-1)?'\n':' ';if(h.has(i))headings.push({at:text.length,text:s});text+=s;});
  return {text,headings};
}
function mentions(text,g,c) {
  // An independent lexical witness, not the app's audience recognition or priority code.
  for(const m of text.matchAll(/\bGrades?\s+([1-6](?:\s*(?:[-–—]|,\s*(?:and\s+)?|and\s+)[1-6])*)\b/gi)){
    const list=[...m[1].matchAll(/[1-6]/g)].map(x=>Number(x[0]));
    if(list.includes(g)||(/[-–—]/.test(m[1])&&list.length===2&&g>=list[0]&&g<=list[1]))return true;
  }
  for(const m of text.matchAll(/\b([1-6](?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth)[ -]+grad(?:e|ers)\b/gi))if((numbers[m[1].toLowerCase()]??parseInt(m[1],10))===g)return true;
  if([...text.matchAll(/\bK\s*[-–—]\s*([1-6])\b/gi)].some(m=>g<=Number(m[1])))return true;
  const cn=String(c);
  return new RegExp(`\\bClass\\s+${cn}\\b|(?:^|\\b(?:students|pupils|families)\\s+in\\s+)Room\\s+${cn}\\b`, 'i').test(text.trim());
}
function witness(card,prepared,g,c){
  for(const side of ['original','revised'])for(const span of card[side]){
    const {text,headings}=prepared[side];assert.equal(text.slice(span.start,span.end),span.text);
    if(mentions(span.text,g,c))return true;
    const h=headings.findLast(x=>x.at<=span.start);
    if(h&&mentions(h.text,g,c)&&!text.slice(h.at+h.text.length,span.start).includes('\n\n'))return true;
    // A titled paragraph may be represented as inline plain text in the VO package.
    const lineStart=text.lastIndexOf('\n',span.start-1)+1;
    const title=text.slice(lineStart,span.start).match(/^[^.!?\n]{2,85}:/)?.[0];
    if(title&&mentions(title,g,c))return true;
  }
  return false;
}
function unmark(result) {
  return Object.fromEntries(Object.entries(result).map(([k,v])=>[k,Array.isArray(v)?v.map(({mentionsSelectedAudience,...old})=>old):v]));
}
for(const [label,pairs] of [['A',read('set_A.json').pairs],['B',read('set_B.json').pairs],['VO',read('vo_pairs.json')]])test(`frozen English ${label} card bytes, order, tiers, offsets and first-group witnesses`,()=>{
  assert.equal(pairs.length,label==='VO'?6:28);
  let selections=0,checkedCards=0,firstGroupCards=0;
  for(const [index,pair] of pairs.entries()){
    const prepared={original:spansForPair(pair,'original'),revised:spansForPair(pair,'revised')};
    const o=prepared.original.text,r=prepared.revised.text;
    for(let g=1;g<=6;g++)for(let c=1;c<=2;c++){
      selections++;
      const base=previous(o,r,g,c), next=current(o,r,g,c);
      assert.deepEqual(unmark(next),base,`${label} case ${index+1} grade ${g} class ${c}`);
      checkedCards+=next.defaultCards.length+next.otherGradeCards.length;
      let generalSeen=false;
      for(const card of next.defaultCards){
        assert.equal(typeof card.mentionsSelectedAudience,'boolean');
        if(!card.mentionsSelectedAudience){generalSeen=true;continue;}
        assert.equal(generalSeen,false,'first group cannot move a card before an earlier unmarked card');
        firstGroupCards++;
        assert(witness(card,prepared,g,c),`Unwitnessed first-group card in ${label} case ${index+1} grade ${g} class ${c}`);
      }
      for(const card of next.otherGradeCards) assert.equal(card.mentionsSelectedAudience,false);
    }
  }
  assert.equal(selections,pairs.length*12);assert(firstGroupCards>0);
  console.log(JSON.stringify({phase4Parity:label,pairs:pairs.length,selections,checkedCards,firstGroupCards}));
});
