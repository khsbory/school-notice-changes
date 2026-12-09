// Supervisor v4 scoring rules; the release engine matches 21b7b44 byte for byte.
const mode = process.argv[2] ?? 'historical';
if (!['historical', 'posthoc-repair'].includes(mode)) throw new Error('Unrecognized v4 replay mode');
const { compareReadingOrder: f } = await import(mode === 'historical' ? './engine-21b7b44.js' : '../../../src/changed-sentences.js');
import fs from 'fs';
const SEV1=new Set(['date','time','place','audience']);
const T={sel:0,sev1Rel:0,G1miss:0,rel:0,G2hit:0,G3irrDefault:0,G4den:0,G4hit:0,relAny:0,irr:0};
const fails=[];
const off=a=>{let pos=0;return a.map(s=>{const st=pos;pos+=s.length+1;return [st,st+s.length];});};
for (const name of ['grok','kimi','neon']){
 const d=JSON.parse(fs.readFileSync(new URL(`./heldout4_${name}.json`, import.meta.url),'utf8'));
 for (const p of d.pairs){
  const oT=p.original.join(' '), rT=p.revised.join(' '); const oO=off(p.original), rO=off(p.revised);
  const covOf=cards=>{const o=new Set(),r=new Set(); for(const c of cards){for(const sp of c.original||[]) oO.forEach(([a,b],i)=>{if(sp.start<b&&sp.end>a)o.add(i);}); for(const sp of c.revised||[]) rO.forEach(([a,b],i)=>{if(sp.start<b&&sp.end>a)r.add(i);});} return {o,r};};
  const hitBy=(ch,cv)=>(ch.original_idx||[]).some(i=>cv.o.has(i))||(ch.revised_idx||[]).some(i=>cv.r.has(i));
  for(let g=1;g<=6;g++)for(let c=1;c<=2;c++){ T.sel++;
   const r=f(oT,rT,g,c); const dc=covOf(r.defaultCards), ac=covOf([...r.defaultCards,...r.otherGradeCards]);
   const isRel=ch=>{const gr=(ch.audience?.grades||[1,2,3,4,5,6]).map(Number); const cl=ch.audience?.classes; return gr.includes(g)&&(cl==null||cl==='all'||(Array.isArray(cl)&&cl.map(Number).includes(c)));};
   const rel=p.changes.filter(isRel), irr=p.changes.filter(ch=>!isRel(ch));
   for(const ch of rel){T.rel++; if(hitBy(ch,ac))T.relAny++; if(hitBy(ch,dc))T.G2hit++; else fails.push({p:p.id,g,c,kind:'REL_NOT_DEFAULT',ck:ch.kind});
     if(SEV1.has(ch.kind)){T.sev1Rel++; if(!hitBy(ch,dc)){T.G1miss++;}}}
   for(const ch of irr){T.irr++; if(hitBy(ch,dc)){T.G3irrDefault++; fails.push({p:p.id,g,c,kind:'IRR_IN_DEFAULT',ck:ch.kind});}}
   if(rel.length){T.G4den++; const first=r.defaultCards[0]; if(first&&rel.some(ch=>hitBy(ch,covOf([first])))) T.G4hit++; else fails.push({p:p.id,g,c,kind:'G4_FIRST_NOT_REL'});}
  }}}
const rates={G1:T.G1miss, G2:T.G2hit/T.rel, G3:T.G3irrDefault/T.sel, G4:T.G4hit/T.G4den, recallAnyTier:T.relAny/T.rel};
const k={}; for(const x of fails){const key=x.kind+':'+(x.ck||''); k[key]=(k[key]||0)+1;}
console.log(JSON.stringify({ commit: mode === 'historical' ? '21b7b443e02ecae43f413cd76572875324733fbf' : null, mode, T, rates, fails, failureKinds: k }));
