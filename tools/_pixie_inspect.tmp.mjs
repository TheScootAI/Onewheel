import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { kit } from './rider_kit.mjs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const K = kit(doc);
const prim = K.primOf('Ch03');
const {data, info} = await sharp(Buffer.from(prim.getMaterial().getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({resolveWithObject:true});
const S=info.width;
const P = prim.getAttribute('POSITION').getArray(), UV = prim.getAttribute('TEXCOORD_0').getArray(), I = prim.getIndices().getArray();
const n = P.length/3;
// weld by position
const key = new Map(); const wid = new Int32Array(n);
for (let i=0;i<n;i++){ const k = [0,1,2].map(j=>Math.round(P[i*3+j]*1e4)).join(','); if(!key.has(k)) key.set(k,i); wid[i]=key.get(k); }
const par = Int32Array.from({length:n},(_, i)=>i); const f=(x)=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;};
for (let t=0;t<I.length;t+=3){ const a=f(wid[I[t]]), b=f(wid[I[t+1]]), c=f(wid[I[t+2]]); par[a]=b; par[f(c)]=f(b); }
const comps = new Map();
for (let t=0;t<I.length;t+=3){ const c=f(wid[I[t]]); let e=comps.get(c); if(!e){e={tris:0,min:[9,9,9],max:[-9,-9,-9],dark:0};comps.set(c,e);} e.tris++;
  for (const i of [I[t],I[t+1],I[t+2]]) for(let k=0;k<3;k++){e.min[k]=Math.min(e.min[k],P[i*3+k]);e.max[k]=Math.max(e.max[k],P[i*3+k]);}
  const u=(UV[I[t]*2]+UV[I[t+1]*2]+UV[I[t+2]*2])/3, w=(UV[I[t]*2+1]+UV[I[t+1]*2+1]+UV[I[t+2]*2+1])/3;
  const o=(Math.min(S-1,Math.floor(w*S))*S+Math.min(S-1,Math.floor(u*S)))*3; if(Math.max(data[o],data[o+1],data[o+2])<56) e.dark++; }
for (const [c,e] of [...comps].sort((a,b)=>b[1].max[1]-a[1].max[1])) if (e.max[1] > 1.3) console.log(c, e.tris, 'dark', e.dark, e.min.map(v=>v.toFixed(3)).join(' '), '|', e.max.map(v=>v.toFixed(3)).join(' '));
console.log('components', comps.size);
// skull centre: from body skin verts above neck weighted to Head
const hb = K.jointBox('Ch03','Head',0.5);
const C=[0,1.47,-0.02];
const compOf = (i)=>f(wid[i]);
const hairC = [...comps].find(([c,e])=>e.tris===3636)[0], bandC=[...comps].find(([c,e])=>e.tris===5722)[0], bodyC=[...comps].find(([c,e])=>e.tris===12400)[0];
const bins = (c, filt) => { const out={}; for(let i=0;i<n;i++){ if(compOf(i)!==c) continue; const p=[P[i*3],P[i*3+1],P[i*3+2]]; if(filt && !filt(p)) continue; const d=Math.hypot(p[0]-C[0],p[1]-C[1],p[2]-C[2]); const b=(Math.round(d*100)); out[b]=(out[b]||0)+1;} return out;};
console.log('hair dist cm', bins(hairC));
console.log('hair |x|<0.1 dist cm', bins(hairC, p=>Math.abs(p[0])<0.1));
console.log('body y>1.45 dist', bins(bodyC, p=>p[1]>1.45));
console.log('band dist', bins(bandC));
// band profile at x~0
for (const zz of [-0.06,-0.03,0,0.03]) { let ys=[]; for(let i=0;i<n;i++) if(compOf(i)===bandC && Math.abs(P[i*3])<0.01 && Math.abs(P[i*3+2]-zz)<0.012) ys.push(P[i*3+1]); console.log('band x0 z',zz, ys.length? [Math.min(...ys).toFixed(3),Math.max(...ys).toFixed(3)]:'-'); }
// band z extent at top
{ let zs=[]; for(let i=0;i<n;i++) if(compOf(i)===bandC && Math.abs(P[i*3])<0.02) zs.push(P[i*3+2]); console.log('band top z', Math.min(...zs).toFixed(3), Math.max(...zs).toFixed(3)); }
// ear cups: band verts |x|>0.09
{ const mn=[9,9,9],mx=[-9,-9,-9]; for(let i=0;i<n;i++) if(compOf(i)===bandC && P[i*3]>0.09) for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],P[i*3+k]);mx[k]=Math.max(mx[k],P[i*3+k]);} console.log('right cup', mn, mx); }
// body skull top & extents above y 1.45
{ const mn=[9,9,9],mx=[-9,-9,-9]; for(let i=0;i<n;i++) if(compOf(i)===bodyC && P[i*3+1]>1.40) for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],P[i*3+k]);mx[k]=Math.max(mx[k],P[i*3+k]);} console.log('skull >1.40', mn, mx); }
// hair scalp extents (|x|<0.12)
{ const mn=[9,9,9],mx=[-9,-9,-9]; for(let i=0;i<n;i++) if(compOf(i)===hairC && Math.abs(P[i*3])<0.115) for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],P[i*3+k]);mx[k]=Math.max(mx[k],P[i*3+k]);} console.log('hair |x|<.115', mn, mx); }
{ const h={}; for(let i=0;i<n;i++) if(compOf(i)===hairC){ const b=Math.floor(Math.abs(P[i*3])*100)+'|'+Math.floor(P[i*3+1]*50)/50; h[b]=(h[b]||0)+1;} console.log(Object.entries(h).sort().map(e=>e.join(':')).join('  ')); }
