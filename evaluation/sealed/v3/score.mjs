// Supervisor v3 scoring rules; the default engine is the archived 9d35564 module.
import { compareChangedSentences as frozen } from './engine-9d35564.js';
import { compareChangedSentences as currentLegacy, compareReadingOrder as currentOrder } from '../../../src/changed-sentences.js';
const mode = process.argv[2] ?? 'historical';
if (!['historical', 'posthoc-legacy', 'posthoc-default'].includes(mode)) throw new Error('Unrecognized v3 replay mode');
const f = mode === 'historical' ? frozen : mode === 'posthoc-legacy' ? currentLegacy
  : (...args) => ({ cards: currentOrder(...args).defaultCards });
import fs from 'fs';
const SEV1=new Set(['date','time','place','audience']);
const T={sev1Rel:0,sev1Miss:0,rel:0,relHit:0,irr:0,irrRemoved:0,selections:0,noChangeSelCards:0};
const fails=[]; const per={};
for (const name of ['grok','kimi','neon']){
 const d=JSON.parse(fs.readFileSync(new URL(`./heldout3_${name}.json`, import.meta.url),'utf8'));
 const P={rel:0,relHit:0,irr:0,irrRemoved:0,sev1Rel:0,sev1Miss:0};
 for (const p of d.pairs){
  const off=a=>{let pos=0;return a.map(s=>{const st=pos;pos+=s.length+1;return [st,st+s.length];});};
  const oT=p.original.join(' '), rT=p.revised.join(' '); const oO=off(p.original), rO=off(p.revised);
  for(let g=1;g<=6;g++)for(let c=1;c<=2;c++){ T.selections++;
   let r; try{ r=f(oT,rT,g,c);}catch(e){fails.push({p:p.id,g,c,kind:'THROW',msg:String(e)});continue;}
   const cov={o:new Set(),r:new Set()};
   for(const card of r.cards){ for(const sp of card.original||[]) oO.forEach(([a,b],i)=>{ if(sp.start<b&&sp.end>a) cov.o.add(i);}); for(const sp of card.revised||[]) rO.forEach(([a,b],i)=>{ if(sp.start<b&&sp.end>a) cov.r.add(i);}); }
   let relHere=0;
   for(const ch of p.changes){
    const gr=(ch.audience?.grades||[1,2,3,4,5,6]).map(Number); const cl=ch.audience?.classes; const clOk=cl==null||cl==='all'||(Array.isArray(cl)&&cl.map(Number).includes(c));
    const relevant=gr.includes(g)&&clOk;
    const hit=(ch.original_idx||[]).some(i=>cov.o.has(i))||(ch.revised_idx||[]).some(i=>cov.r.has(i));
    if(relevant){ relHere++; T.rel++;P.rel++; if(hit){T.relHit++;P.relHit++;} else fails.push({p:p.id,g,c,kind:'REL_MISS',ck:ch.kind});
      if(SEV1.has(ch.kind)){T.sev1Rel++;P.sev1Rel++; if(!hit){T.sev1Miss++;P.sev1Miss++;}} }
    else { T.irr++;P.irr++; if(!hit){T.irrRemoved++;P.irrRemoved++;} else fails.push({p:p.id,g,c,kind:'IRR_SHOWN',ck:ch.kind}); }
   }
   if(!relHere && r.cards.length) T.noChangeSelCards++;
  }}
 per[name]=P;
}
const res={commit:mode === 'historical' ? '9d35564b9b7955fa2c36a6305b035bc249448964' : '21b7b443e02ecae43f413cd76572875324733fbf', mode,T,per,rates:{relRecall:T.relHit/T.rel,irrRemoval:T.irrRemoved/T.irr},fails};
const k={}; for(const x of fails){const key=x.kind+':'+(x.ck||''); k[key]=(k[key]||0)+1;}
console.log(JSON.stringify({ ...res, failureKinds: k }));
