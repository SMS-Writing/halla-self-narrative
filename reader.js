/* 파일 읽기 (docx · hwpx · pdf · txt) — 본편과 같은 코드. Copyright © 2026 선민서 */
async function zipEntries(file,want){
 const u=new Uint8Array(await file.arrayBuffer()),dv=new DataView(u.buffer),out={};
 let e=-1;for(let i=u.length-22;i>=0;i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break}}
 if(e<0)throw new Error('압축 형식(docx·hwpx)이 아닙니다');
 const n=dv.getUint16(e+10,true);let o=dv.getUint32(e+16,true);
 for(let k=0;k<n;k++){
  const m=dv.getUint16(o+10,true),cs=dv.getUint32(o+20,true),nl=dv.getUint16(o+28,true),xl=dv.getUint16(o+30,true),cl=dv.getUint16(o+32,true),lo=dv.getUint32(o+42,true);
  const name=new TextDecoder().decode(u.slice(o+46,o+46+nl));
  if(want(name)){const ds=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true),raw=u.slice(ds,ds+cs);
   out[name]=m===0?new TextDecoder().decode(raw):await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()}
  o+=46+nl+xl+cl;
 }
 return out;
}
/* PDF 읽기: pdf.js(Apache-2.0)를 PDF를 올릴 때만 불러옴 */
let PDFJS=null;
function loadScript(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('PDF 읽기 도구를 불러오지 못했습니다'));document.head.appendChild(s)})}
async function readPdf(f){
 if(!PDFJS){await loadScript('vendor/pdfjs/pdf.min.js');PDFJS=window.pdfjsLib;PDFJS.GlobalWorkerOptions.workerSrc='vendor/pdfjs/pdf.worker.min.js'}
 let doc;try{doc=await PDFJS.getDocument({data:new Uint8Array(await f.arrayBuffer()),cMapUrl:'vendor/pdfjs/cmaps/',cMapPacked:true}).promise}catch(e){throw new Error(/Password/i.test(e.name||e.message)?'암호가 걸린 PDF라 읽을 수 없습니다. 암호를 풀고 다시 올려 주세요.':'열 수 없는 PDF입니다. 파일이 손상되지 않았는지 확인하거나 .docx·.hwpx로 올려 주세요.')}
 const all=[];
 for(let pn=1;pn<=doc.numPages;pn++){
  const page=await doc.getPage(pn),tc=await page.getTextContent();
  const it=tc.items.filter(i=>i.str!==undefined&&i.str.trim()).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],w:i.width,h:Math.abs(i.transform[3])||i.height||10}));
  it.sort((a,b)=>b.y-a.y||a.x-b.x);
  const lines=[];
  for(const i of it){const L=lines.find(l=>Math.abs(l.y-i.y)<=Math.max(2,i.h*0.35));
   if(L){L.items.push(i)}else lines.push({y:i.y,items:[i]})}
  lines.forEach(l=>{l.items.sort((a,b)=>a.x-b.x);let t='',end=null;
   for(const i of l.items){const g=end===null?0:i.x-end,hb=/[가-힣]/.test(i.s[0]||'')&&/[A-Za-z0-9)]$/.test(t);if(end!==null&&g>i.h*(hb?0.3:0.17)&&!t.endsWith(' ')&&!i.s.startsWith(' '))t+=' ';t+=i.s;end=i.x+i.w}
   l.t=t.replace(/\s+/g,' ').trim();l.x0=l.items[0].x;l.x1=end;l.h=Math.max(...l.items.map(i=>i.h));l.page=pn});
  lines.sort((a,b)=>b.y-a.y);
  all.push(...lines.filter(l=>l.t&&!/^[-–—\s]*\d{1,3}[-–—\s]*$/.test(l.t)&&!/^-?\s*\d+\s*\/\s*\d+\s*-?$/.test(l.t)));
 }
 if(!all.length||all.map(l=>l.t).join('').replace(/\s/g,'').length<2)throw new Error('글자가 없는 PDF(스캔한 이미지)라 읽을 수 없습니다. 원본 .docx나 .hwpx로 올려 주세요.');
 const med=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)]||0};
 const bodyH=med(all.map(l=>l.h)),body=[],notes=[];
 all.forEach(l=>(l.h<bodyH*0.82?notes:body).push(l));
 const left=med(body.map(l=>Math.round(l.x0))),right=[...body.map(l=>l.x1)].sort((a,b)=>a-b)[Math.floor(body.length*0.9)]||0;
 const gaps=[];for(let i=1;i<body.length;i++)if(body[i].page===body[i-1].page)gaps.push(body[i-1].y-body[i].y);const gap=med(gaps)||bodyH*1.6;
 // 문단 나누기 + 줄 끝 이음 판단(한글 단어가 줄 끝에서 잘렸는지)
 const groups=[];let g=null;
 body.forEach((l,i)=>{const prev=body[i-1];
  const brk=!prev||prev.x1<right-bodyH*2.2||l.x0>left+bodyH*0.8||(l.page===prev.page&&prev.y-l.y>gap*1.45)||Math.abs(l.x0-left)>bodyH*6;
  if(brk||!g){g=[];groups.push(g)}g.push(l)});
 const words=new Set(),wc={};body.forEach(l=>l.t.split(/\s+/).forEach(w=>{const k=w.replace(/[^가-힣A-Za-z0-9]/g,'');if(k){words.add(k);wc[k]=(wc[k]||0)+1}}));
 const joins=[];groups.forEach(G=>G.forEach((l,i)=>{if(i)joins.push([G[i-1],l])}));
 const dec=joins.map(([a,b])=>{const at=a.t.split(' ').pop(),bt=b.t.split(' ')[0];
  if(/[A-Za-z]-$/.test(at))return 'hy';
  if(!/[가-힣]$/.test(at)||!/^[가-힣]/.test(bt))return 'sp';
  const A=at.replace(/[^가-힣A-Za-z0-9]/g,''),B=bt.replace(/[^가-힣A-Za-z0-9]/g,'');
  const SOLO=/^(수|것|등|및|더|잘|못|안|그|이|저|한|두|세|네|몇|각|전|총|또|꼭|곧|늘|단|왜|뭐|좀|때|중|간|내|외|후|앞|뒤|위|곳|면|측|데|바|줄|채|듯|뿐|만|분|번|개|명|년|월|일|건|씩)$/;
  const PART=/^(을|를|은|는|가|의|에|도|만|와|과|로|으로|에서|에게|께|까지|부터|보다|처럼|마저|조차|이나|나|란|이란|라는|이라는|로서|로써|으로서|으로써)$/;
  const VEND=/^(한다|하는|하고|하며|하면|하여|해야|했다|하지|하게|하기|하거나|하던|했던|하려|하려면|하므로|하지만|했지만|해도|하여도|되거나|되지만|되던|한|할|함|합니다|했고|했으나|하였다|된다|되는|되고|되어|되며|된|될|됨|됩니다|됐다|되었다|시킨다|시키는|적|적인|적으로|성|화|화된|화한다|들|들은|들이|들을|들의)$/;
  const Bp=B.replace(/[^가-힣]/g,'');
  if(/^(다|요|고|며|면|지|게|서|니|까|죠|라|자)[.,!?…”’"')]*$/.test(bt))return 'nj';
  if(A.length===1&&!SOLO.test(A))return 'nj';
  if(VEND.test(Bp)&&/(야|게|지|고|도|록|려|면|서)$/.test(A))return 'sp';
  if(PART.test(Bp)||VEND.test(Bp))return 'nj';
  if(A.length===1&&SOLO.test(A))return 'sp';
  if(words.has(A+B)||(words.has(A+B.slice(0,1))&&!words.has(A)))return 'nj';
  if((wc[A]||0)>0&&(wc[B]||0)>0&&words.has(A)&&words.has(B)&&A.length>1&&B.length>1)return 'sp?';
  return '?'});
 const ragged=joins.filter(([a])=>a.x1<right-bodyH*2.5).length>joins.length*0.3;
 const nNj=dec.filter(d=>d==='nj').length,nSp=dec.filter(d=>d==='sp?').length,def=ragged?'sp':(nNj>=nSp?'nj':'sp');
 let k=0;const paras=groups.map(G=>G.reduce((cur,l,i)=>{if(!i)return l.t;const d=dec[k++];
  if(d==='hy')return cur.slice(0,-1)+l.t;if(d==='nj'||(d==='?'&&def==='nj'))return cur+l.t;return cur+' '+l.t},''));
 let t=paras.join('\n');
 const nt=[];notes.forEach((l,i)=>{const prev=notes[i-1];if(prev&&prev.page===l.page&&prev.y-l.y<l.h*1.8&&!/^\d{1,3}[).]?\s/.test(l.t))nt[nt.length-1]+=' '+l.t;else nt.push(l.t)});
 if(nt.length)t+='\n[각주]\n'+nt.join('\n');
 return t;
}
async function readAnyFile(f){
 // 휴대폰(구글 드라이브·카톡 받은 파일 등)은 파일 이름에 확장자가 없을 때가 있어 종류(MIME)로도 판단
 const ty=f.type||'',ext=(f.name.match(/\.([a-z0-9]+)$/i)||[])[1];
 if(!ext){const m={'application/pdf':'pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx','application/haansofthwpx':'hwpx','application/vnd.hancom.hwpx':'hwpx','text/plain':'txt','application/x-hwp':'hwp','application/haansofthwp':'hwp'}[ty];if(m)f=new File([f],(f.name||'파일')+'.'+m,{type:ty})}
 if(!/\.(docx|hwpx|pdf|txt|md|hwp)$/i.test(f.name))throw new Error('이 파일은 읽을 수 없습니다'+(ext?' (.'+ext+')':'')+'. .docx, .hwpx, .pdf, .txt 파일을 올려 주세요. (.doc는 워드에서 .docx로 저장해 주세요)');
 if(/\.hwp$/i.test(f.name))throw new Error('한글(.hwp) 파일은 읽을 수 없습니다. 한글에서 ‘다른 이름으로 저장’ → .hwpx 또는 .docx로 저장해 올려 주세요.');
 if(/\.pdf$/i.test(f.name))return await readPdf(f);
 if(/\.hwpx$/i.test(f.name)){const z=await zipEntries(f,n=>/^Contents\/section\d+\.xml$/.test(n));const keys=Object.keys(z).sort((a,b)=>parseInt(a.match(/\d+/))-parseInt(b.match(/\d+/)));if(!keys.length)throw new Error('한글 본문을 찾지 못했습니다');
  const own=(t,p)=>{let a=t.parentNode;while(a&&a.localName!=='p')a=a.parentNode;return a===p};
  return keys.map(k=>{const d=new DOMParser().parseFromString(z[k],'application/xml');return [...d.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].filter(t=>own(t,p)).map(t=>t.textContent).join('')).filter(x=>x.trim()).join('\n')}).join('\n')}
 if(/\.docx$/i.test(f.name)){const z=await zipEntries(f,n=>n==='word/document.xml'||n==='word/footnotes.xml'),W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  if(!z['word/document.xml'])throw new Error('본문을 찾지 못했습니다');
  const ptext=xml=>{const d=new DOMParser().parseFromString(xml,'application/xml');return [...d.getElementsByTagNameNS(W,'p')].map(p=>[...p.getElementsByTagNameNS(W,'t')].map(t=>t.textContent).join('')).filter(x=>x.trim())};
  let t=ptext(z['word/document.xml']).join('\n');
  if(z['word/footnotes.xml']){const fn=ptext(z['word/footnotes.xml']);if(fn.length)t+='\n[각주]\n'+fn.map((x,i)=>(i+1)+') '+x).join('\n')}
  return t}
 return await f.text();
}
async function readDocx(file){
 const u=new Uint8Array(await file.arrayBuffer()),dv=new DataView(u.buffer);
 let e=-1;for(let i=u.length-22;i>=0;i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break}}
 if(e<0)throw new Error('docx 형식이 아닙니다');
 const n=dv.getUint16(e+10,true);let o=dv.getUint32(e+16,true);
 for(let k=0;k<n;k++){
  const m=dv.getUint16(o+10,true),cs=dv.getUint32(o+20,true),nl=dv.getUint16(o+28,true),xl=dv.getUint16(o+30,true),cl=dv.getUint16(o+32,true),lo=dv.getUint32(o+42,true);
  const name=new TextDecoder().decode(u.slice(o+46,o+46+nl));
  if(name==='word/document.xml'){
   const ds=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true),raw=u.slice(ds,ds+cs);
   const xml=m===0?new TextDecoder().decode(raw):await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
   const d=new DOMParser().parseFromString(xml,'application/xml'),W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
   return [...d.getElementsByTagNameNS(W,'p')].map(p=>[...p.getElementsByTagNameNS(W,'t')].map(t=>t.textContent).join('')).filter(s=>s.trim()).join('\n');
  }
  o+=46+nl+xl+cl;
 }
 throw new Error('본문을 찾지 못했습니다');
}

