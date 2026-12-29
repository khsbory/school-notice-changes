// Heading check for set C, written before set C existed. Renders the built app and reads the screen, not engine fields.
// Usage: node score_heading.mjs <set> <screen.json> . screen.json is produced by screen.py: one record per pair, grade, class.
// H1: every card under the first heading names the selected grade or class in its sentences, or sits under a notice heading line that does.
// H2: no "(0)" and no claim that nothing changed for the child. Informational: own-change hit rate, precision.
import fs from 'fs';
const [set,file]=process.argv.slice(2);const ps=JSON.parse(fs.readFileSync(`set_${set}.json`,'utf8')).pairs,rec=JSON.parse(fs.readFileSync(file,'utf8'));
const ORD=['','first','second','third','fourth','fifth','sixth'];
const grades=t=>{const g=new Set();for(const m of t.matchAll(/\bgrades?\s+((?:[1-6])(?:\s*(?:,\s*(?:and\s+)?|and\s+|&\s*|or\s+|through\s+|to\s+|[-–—]\s*)[1-6])*)/gi)){const n=[...m[1].matchAll(/[1-6]/g)].map(x=>+x[0]);if(/[-–—]|through|to/.test(m[1])&&n.length===2)for(let i=n[0];i<=n[1];i++)g.add(i);n.forEach(x=>g.add(x));}
 for(const m of t.matchAll(/\b([1-6])(?:st|nd|rd|th)[ -]+grade/gi))g.add(+m[1]);ORD.forEach((w,i)=>{if(i&&new RegExp('\\b'+w+'[ -]+grade','i').test(t))g.add(i);});
 for(const m of t.matchAll(/\bK\s*[-–—]\s*([1-6])/g))for(let i=1;i<=+m[1];i++)g.add(i);if(/\ball grades\b/i.test(t))for(let i=1;i<=6;i++)g.add(i);return g;};
const cls=(t,c)=>new RegExp('\\b(?:class|room)\\s+'+c+'\\b','i').test(t);const norm=s=>s.replace(/\s+/g,' ').trim();
const R={selections:0,H1cards:0,H1bad:[],H2bad:[],ownSel:0,ownHit:0,firstCards:0,firstRelevant:0};
for(const r of rec){R.selections++;const p=ps.find(x=>x.id===r.id);const {grade:g,class:c}=r;
 const scope=(side,i)=>{const H=new Set(p[side+'_headings']);for(let k=i;k>=0;k--)if(H.has(k))return p[side][k];return '';};
 const idx=(side,t)=>p[side].map((s,i)=>norm(t).includes(norm(s))?i:-1).filter(i=>i>=0);
 const rel=p.changes.filter(ch=>ch.audience.grades.includes(g)&&(ch.audience.classes==='all'||ch.audience.classes.includes(c)));
 const own=rel.filter(ch=>!(ch.audience.grades.length===6&&ch.audience.classes==='all'));let hit=false;
 for(const cd of r.first){R.H1cards++;R.firstCards++;const o=idx('original',cd.original),v=idx('revised',cd.revised);
  const t=[cd.original,cd.revised,...o.map(i=>scope('original',i)),...v.map(i=>scope('revised',i))].join(' \n ');
  if(!grades(t).has(g)&&!cls(t,c))R.H1bad.push([r.id,g,c,cd.revised||cd.original]);
  const h=a=>a.some(ch=>ch.original_idx.some(i=>o.includes(i))||ch.revised_idx.some(i=>v.includes(i)));if(h(own))hit=true;if(h(rel))R.firstRelevant++;}
 if(own.length){R.ownSel++;if(hit)R.ownHit++;}
 if(/\(0\)|no changes? (?:for|affect)/i.test(r.headings.join(' | ')+' '+r.notes))R.H2bad.push([r.id,g,c,r.headings]);}
console.log(JSON.stringify({...R,H1bad:R.H1bad.length,H2bad:R.H2bad.length,ex:R.H1bad.slice(0,5),ex2:R.H2bad.slice(0,3)},null,1),'PASS',!R.H1bad.length&&!R.H2bad.length);
fs.writeFileSync(`score/heading_${set}.json`,JSON.stringify(R,null,1));
