// Supervisor scorer, English held-out. Same G1-G4 definitions as Korean v4. Written before any English score was seen.
// Usage: node score.mjs <set A|B> <app dir> <commit>. Input joining: heading on its own line, other sentences joined by a space.
import fs from 'fs'; import {pathToFileURL} from 'url';
const [set,app,commit]=process.argv.slice(2);
const {compareReadingOrder:f}=await import(pathToFileURL(app+'/src/changed-sentences.js').href);
const SEV1=new Set(['date','time','place','audience']);
const T={pairs:0,sel:0,sev1Rel:0,G1miss:0,rel:0,G2hit:0,G3irrDefault:0,G4den:0,G4hit:0,relAny:0,irr:0}; const fails=[];
const build=(a,h)=>{const H=new Set(h);let t='';const o=[];a.forEach((s,i)=>{if(i)t+=(H.has(i)||H.has(i-1))?'\n':' ';o.push([t.length,t.length+s.length]);t+=s;});return [t,o];};
for(const p of JSON.parse(fs.readFileSync(new URL(`./set_${set}.json`,import.meta.url),'utf8')).pairs){T.pairs++;
 const [oT,oO]=build(p.original,p.original_headings),[rT,rO]=build(p.revised,p.revised_headings);
 const cov=cards=>{const o=new Set(),r=new Set();for(const c of cards){for(const s of c.original||[])oO.forEach(([a,b],i)=>{if(s.start<b&&s.end>a)o.add(i);});for(const s of c.revised||[])rO.forEach(([a,b],i)=>{if(s.start<b&&s.end>a)r.add(i);});}return{o,r};};
 const hit=(ch,cv)=>ch.original_idx.some(i=>cv.o.has(i))||ch.revised_idx.some(i=>cv.r.has(i));
 for(let g=1;g<=6;g++)for(let c=1;c<=2;c++){T.sel++;const r=f(oT,rT,g,c),D=r.defaultCards||[],dc=cov(D),ac=cov([...D,...(r.otherGradeCards||[])]);
  const isRel=ch=>ch.audience.grades.includes(g)&&(ch.audience.classes==='all'||ch.audience.classes.includes(c));
  const rel=p.changes.filter(isRel),irr=p.changes.filter(x=>!isRel(x));
  for(const ch of rel){T.rel++;if(hit(ch,ac))T.relAny++;const h=hit(ch,dc);if(h)T.G2hit++;else fails.push({p:p.id,g,c,kind:'REL_NOT_DEFAULT',ck:ch.kind});if(SEV1.has(ch.kind)){T.sev1Rel++;if(!h)T.G1miss++;}}
  for(const ch of irr){T.irr++;if(hit(ch,dc)){T.G3irrDefault++;fails.push({p:p.id,g,c,kind:'IRR_IN_DEFAULT',ck:ch.kind});}}
  if(rel.length){T.G4den++;if(D[0]&&rel.some(ch=>hit(ch,cov([D[0]]))))T.G4hit++;else fails.push({p:p.id,g,c,kind:'G4_FIRST_NOT_REL'});}
 }}
const rates={G1:T.G1miss,G2:T.G2hit/T.rel,G3:T.G3irrDefault/T.sel,G4:T.G4hit/T.G4den,recallAnyTier:T.relAny/T.rel};
fs.writeFileSync(new URL(`./score/result_${set}_${commit}.json`,import.meta.url),JSON.stringify({commit,T,rates,fails},null,1));
console.log(JSON.stringify({T,rates}),'PASS',rates.G1===0&&rates.G2===1&&rates.G4>=0.9);
