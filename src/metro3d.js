import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {Reflector} from 'three/addons/objects/Reflector.js';

/* =====================================================================
   Metro Effect: a first-person metro journey driven by journey.json.
   You start on the platform (title + one-line intro), turn, board the
   train and ride from station to station. At every stop the doors
   open, the station sign shows the name, then the platform screen
   shows the photo and the details one page at a time.
   Two scenes: the world (stations, tunnels) gets speed blur, the car
   is drawn on top. When the train stands still both share one depth
   buffer, so the car reads correctly from the platform.
   ===================================================================== */
const host=document.getElementById('metro');
const DOC=document.documentElement;
const J=window.__J||{},LBL=window.__LBL||{};
const mob=matchMedia('(max-width: 760px)').matches||matchMedia('(pointer: coarse)').matches;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const TEST=!!window.__TEST;
const DISP=(J.theme&&J.theme.font)||'';
const FX=`${DISP?`"${DISP}", `:''}Archivo, "Arial Narrow", Arial, sans-serif`,FM='"JetBrains Mono", ui-monospace, Menlo, monospace';
const halt=()=>new Promise(()=>{});/* stops this module quietly */
if(DOC.classList.contains('no3d')){host&&host.remove();await halt()}
try{await Promise.race([Promise.all([`800 120px ${FX}`,`700 60px ${FX}`,`600 60px ${FX}`,`500 40px ${FX}`,`700 40px ${FM}`,`600 30px ${FM}`].map(f=>document.fonts.load(f))),new Promise(r=>setTimeout(r,2500))])}catch(e){}

let renderer;
try{renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',stencil:false});if(!renderer.capabilities.isWebGL2)throw new Error('webgl2')}
catch(e){window.__no3d&&window.__no3d();host&&host.remove();await halt()}
const DPR=Math.min(devicePixelRatio||1,mob?1.3:1.6);
renderer.setPixelRatio(DPR);renderer.setSize(innerWidth,innerHeight);
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.autoClear=false;
host.appendChild(renderer.domElement);
const world=new THREE.Scene(),car=new THREE.Scene();
world.fog=new THREE.FogExp2(0x060606,.009);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.03,700);
const ANI=Math.min(8,renderer.capabilities.getMaxAnisotropy()),Q=mob?512:1024;

/* ---------- helpers ---------- */
const V3=THREE.Vector3,clamp=THREE.MathUtils.clamp,lerp=THREE.MathUtils.lerp;
const ss=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const damp=(a,b,l,dt)=>a+(b-a)*(1-Math.exp(-l*dt));
function trap(u,a=.3){u=clamp(u,0,1);const vm=1/(1-a);if(u<a)return .5*vm/a*u*u;if(u<1-a)return .5*vm*a+vm*(u-a);const w=1-u;return 1-.5*vm/a*w*w}
function uvs(g,su,sv){const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*su,uv.getY(i)*sv);uv.needsUpdate=true;return g}
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function T(c,o={}){const t=new THREE.CanvasTexture(c);if(o.srgb!==false)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=ANI;if(o.wrap!==false)t.wrapS=t.wrapT=THREE.RepeatWrapping;return t}
const gry=v=>{v=clamp(v,0,1)*255|0;return `rgb(${v},${v},${v})`};
const hexRGB=h=>{h=String(h||'#888').replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16)||0;return[(n>>16)&255,(n>>8)&255,n&255]};
function shade(h,j){const [r,g,b]=hexRGB(h);return `rgb(${Math.min(255,r*j)|0},${Math.min(255,g*j)|0},${Math.min(255,b*j)|0})`}
function mixHex(a,b,t){const A=hexRGB(a),B=hexRGB(b);return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('')}
const lum=h=>{const [r,g,b]=hexRGB(h);return(.2126*r+.7152*g+.0722*b)/255};
const onDark=h=>lum(h)<.45?mixHex(h,'#ffffff',.38):h;/* accent text that stays readable on dark screens */
function nrm(hc,str){const w=hc.width,h=hc.height,src=hc.getContext('2d').getImageData(0,0,w,h).data,H=new Float32Array(w*h);
 for(let i=0;i<w*h;i++)H[i]=src[i*4]/255;const out=cv(w,h),ctx=out.getContext('2d'),img=ctx.createImageData(w,h),d=img.data;
 for(let y=0;y<h;y++){const ym=((y-1+h)%h)*w,yp=((y+1)%h)*w,yr=y*w;for(let x=0;x<w;x++){const xm=(x-1+w)%w,xp=(x+1)%w;
  const dx=(H[yr+xp]-H[yr+xm])*str,dy=(H[yp+x]-H[ym+x])*str,l=Math.sqrt(dx*dx+dy*dy+1),i=(yr+x)*4;
  d[i]=(-dx/l*.5+.5)*255;d[i+1]=(dy/l*.5+.5)*255;d[i+2]=(1/l*.5+.5)*255;d[i+3]=255}}
 ctx.putImageData(img,0,0);return out}
function noise(g,w,h,a,n){for(let i=0;i<n;i++){g.fillStyle=Math.random()<.5?`rgba(0,0,0,${Math.random()*a})`:`rgba(255,255,255,${Math.random()*a})`;g.fillRect(Math.random()*w,Math.random()*h,1,1)}}
function drawRR(p,x1,y1,x2,y2,r){p.moveTo(x1+r,y1);p.lineTo(x2-r,y1);p.quadraticCurveTo(x2,y1,x2,y1+r);p.lineTo(x2,y2-r);p.quadraticCurveTo(x2,y2,x2-r,y2);p.lineTo(x1+r,y2);p.quadraticCurveTo(x1,y2,x1,y2-r);p.lineTo(x1,y1+r);p.quadraticCurveTo(x1,y1,x1+r,y1);return p}
const CLK=J.clock||{};
const clockTxt=()=>{try{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',...(CLK.timeZone?{timeZone:CLK.timeZone}:{})}).format(new Date())+(CLK.label?'  '+String(CLK.label).toUpperCase():'')}catch(e){return ''}};
function setF(g,wt,px,fam=FX,stretch='normal'){g.font=`${wt} ${px}px ${fam}`;try{g.fontStretch=stretch}catch(e){}}
function splitTwo(g,t){const w=t.split(' ');if(w.length<2)return[t];let best=[t],bw=1e9;for(let i=1;i<w.length;i++){const a=w.slice(0,i).join(' '),b=w.slice(i).join(' '),m=Math.max(g.measureText(a).width,g.measureText(b).width);if(m<bw){bw=m;best=[a,b]}}return best}
function wrap(g,text,x,y,maxW,lh,maxLines=4,measureOnly=false){const words=String(text||'').split(/\s+/);let line='',n=0;for(const w of words){const t=line?line+' '+w:w;if(g.measureText(t).width>maxW&&line){if(n===maxLines-1){line=trunc(g,line+' '+w,maxW);break}if(!measureOnly)g.fillText(line,x,y+n*lh);n++;line=w}else line=t}if(line){if(!measureOnly)g.fillText(trunc(g,line,maxW),x,y+n*lh);n++}return n}
function trunc(g,t,maxW){t=String(t||'');if(g.measureText(t).width<=maxW)return t;while(t.length>4&&g.measureText(t+'…').width>maxW)t=t.slice(0,-1);return t.trim()+'…'}
const up=s=>String(s||'').toUpperCase();
const fmtL=(s,o)=>String(s||'').replace(/\{(\w+)\}/g,(_,k)=>o[k]??'');

/* ---------- content ---------- */
const PAL=['#1c9a8f','#2a6fd6','#d9971a','#6b4fc8','#d4552b','#2a5bd7','#0f8a7e','#18a160','#c2417a','#5a7d1a','#b8860b','#3d5a80'];
const LINE=(J.line&&J.line.color)||'#e5412d',LNAME=(J.line&&J.line.name)||'Line 1';
const STN=(J.stations||[]).slice(0,14);
const ST=[{t:J.title||'',post:J.subtitle||'',org:J.subtitle||'',yr:J.meta||LNAME,band:LINE,r:[],hero:true,intro:J.intro||'',img:J.image||null,cap:J.imageCaption||''}]
 .concat(STN.map((s,i)=>({t:s.name||`Station ${i+1}`,post:s.subtitle||'',org:s.about||s.subtitle||'',yr:s.meta||'',band:s.color||PAL[i%PAL.length],r:(Array.isArray(s.details)?s.details:(s.details?[s.details]:[])).filter(Boolean),label:s.detailsLabel||LBL.details||'Details',img:s.image||null,cap:s.imageCaption||''})));
const NS=ST.length;

/* ---------- theme ---------- */
const PRESETS={
 modern:{car:{wall:'#d3d6da',seat:'#1d2b52',seatA:'#b8382b',seatB:'#2c9a95',seatStyle:'bench',floor:'#4a525b',poles:'#e6e9ee',body:'#c3c9d0',light:'cool',led:''},station:{tile:'#eeede8',grout:'#b2ada3',floor:'#c8c5be',ceiling:'#5b5f66',cross:'#e3e1da'}},
 classic:{car:{wall:'#e6dcc8',seat:'#6f1d22',seatA:'#d9a441',seatB:'#244a75',seatStyle:'bench',floor:'#5b4a3a',poles:'#d6b25e',body:'#a8302a',light:'warm',led:''},station:{tile:'#f0e6cf',grout:'#a3937a',floor:'#b8a98f',ceiling:'#4a4136',cross:'#e8dcc0'}},
 steel:{car:{wall:'#b9bec4',seat:'#e0791f',seatA:'#e0791f',seatB:'#e0791f',seatStyle:'bucket',floor:'#3d5a80',poles:'#f2f4f7',body:'#b3b9c0',light:'cool',led:''},station:{tile:'#dbe4ec',grout:'#8b97a3',floor:'#98a1a9',ceiling:'#3a3f47',cross:'#cfd9e2'}},
 night:{car:{wall:'#2b2e36',seat:'#15171c',seatA:'#7c4dff',seatB:'#00c2a8',seatStyle:'bench',floor:'#1b1d22',poles:'#9aa0a8',body:'#22262d',light:'neutral',led:'#7c4dff'},station:{tile:'#30343c',grout:'#16181c',floor:'#3b3e45',ceiling:'#121418',cross:'#2a2e35'}}};
const TH=J.theme||{},PR=PRESETS[TH.preset]||PRESETS.modern;
const TC=Object.assign({},PR.car,TH.car||{}),TS=Object.assign({},PR.station,TH.station||{});
const LT={cool:'#eef4ff',neutral:'#fff6ea',warm:'#ffd9a6'}[TC.light]||TC.light||'#eef4ff';
const STRIPE=TC.stripe||LINE;

/* ---------- images (data URIs or same-origin paths; remote ones need CORS) ---------- */
const IMG=new Map();
function getImg(src,cb){if(!src)return null;let o=IMG.get(src);if(!o){const el=new Image();if(/^https?:/i.test(src))el.crossOrigin='anonymous';o={el,ok:false,cbs:[]};el.onload=()=>{o.ok=true;o.cbs.splice(0).forEach(f=>f())};el.onerror=()=>{o.err=true};el.src=src;IMG.set(src,o)}if(cb){o.ok?cb():o.cbs.push(cb)}return o}
function drawCover(g,el,x,y,w,h,fx=.5,fy=.42){const iw=el.naturalWidth,ih=el.naturalHeight;if(!iw||!ih)return;const s=Math.max(w/iw,h/ih),sw=w/s,sh=h/s;g.drawImage(el,(iw-sw)*fx,(ih-sh)*fy,sw,sh,x,y,w,h)}
const imgOK=s=>{const o=s.img&&getImg(s.img);return o&&o.ok?o.el:null};

/* ---------- procedural PBR textures ---------- */
function tiles(o){const px=o.px,C=cv(px,px),H=cv(px,px),R=cv(px,px),c=C.getContext('2d'),h=H.getContext('2d'),r=R.getContext('2d');
 c.fillStyle=o.grout;c.fillRect(0,0,px,px);h.fillStyle='#000';h.fillRect(0,0,px,px);r.fillStyle=gry(o.groutRough);r.fillRect(0,0,px,px);
 const rows=Math.round(px/o.th),cols=Math.round(px/o.tw),gw=o.gw;
 for(let y=0;y<rows;y++)for(let x=-1;x<=cols;x++){const ox=o.brick&&(y&1)?o.tw/2:0,X=x*o.tw+ox+gw/2,Y=y*o.th+gw/2,w=o.tw-gw,hh=o.th-gw;
  c.fillStyle=shade(o.base,1+(Math.random()*2-1)*o.jit);c.fillRect(X,Y,w,hh);
  for(let b=0;b<o.bevel;b++){h.fillStyle=gry(.3+.7*Math.sin((b+1)/o.bevel*Math.PI/2));h.fillRect(X+b,Y+b,w-2*b,hh-2*b)}
  r.fillStyle=gry(o.rough*(1+(Math.random()*2-1)*.25));r.fillRect(X,Y,w,hh)}
 if(o.cloud)for(let i=0;i<70;i++){const x=Math.random()*px,y=Math.random()*px,rad=px*(.04+Math.random()*.14),gr=c.createRadialGradient(x,y,0,x,y,rad),a=Math.random()*.06;gr.addColorStop(0,`rgba(${o.cloud},${a})`);gr.addColorStop(1,`rgba(${o.cloud},0)`);c.fillStyle=gr;c.fillRect(x-rad,y-rad,rad*2,rad*2)}
 if(o.speck)for(let i=0;i<o.speck;i++){const s=Math.random();c.fillStyle=s<.45?`rgba(38,36,34,${.3+Math.random()*.5})`:s<.8?`rgba(255,255,255,${.25+Math.random()*.5})`:'rgba(125,112,98,.45)';const z=Math.random()*1.7+.5;c.fillRect(Math.random()*px,Math.random()*px,z,z)}
 noise(c,px,px,.05,px*px/12);
 return {map:T(C),normalMap:T(nrm(H,o.ns||3),{srgb:false}),roughnessMap:T(R,{srgb:false})}}
function tactileTex(px){const C=cv(px,px),H=cv(px,px),c=C.getContext('2d'),h=H.getContext('2d');c.fillStyle='#dcaa1a';c.fillRect(0,0,px,px);h.fillStyle='#000';h.fillRect(0,0,px,px);
 const n=8,s=px/n;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const cx=(x+.5)*s,cy=(y+.5)*s,r=s*.3,gr=h.createRadialGradient(cx,cy,0,cx,cy,r);gr.addColorStop(0,'#fff');gr.addColorStop(.75,'#999');gr.addColorStop(1,'#000');h.fillStyle=gr;h.beginPath();h.arc(cx,cy,r,0,7);h.fill();c.fillStyle='rgba(255,255,255,.1)';c.beginPath();c.arc(cx-r*.25,cy-r*.25,r*.45,0,7);c.fill()}
 noise(c,px,px,.08,px*px/8);return {map:T(C),normalMap:T(nrm(H,4),{srgb:false})}}
function slatTex(px,base){const C=cv(px,px),H=cv(px,px),c=C.getContext('2d'),h=H.getContext('2d');c.fillStyle='#0b0c0e';c.fillRect(0,0,px,px);h.fillStyle='#000';h.fillRect(0,0,px,px);
 const n=10,s=px/n;for(let i=0;i<n;i++){const y=i*s+1,sh=s-Math.max(3,s*.18);c.fillStyle=base;c.fillRect(0,y,px,sh);for(let b=0;b<3;b++){h.fillStyle=gry(.4+.2*b);h.fillRect(0,y+b,px,sh-2*b)}}
 noise(c,px,px,.05,px*px/10);return {map:T(C),normalMap:T(nrm(H,3),{srgb:false})}}
function concreteTex(w,h){const C=cv(w,h),H=cv(w,h),c=C.getContext('2d'),g=H.getContext('2d');c.fillStyle='#6f6c66';c.fillRect(0,0,w,h);g.fillStyle='#808080';g.fillRect(0,0,w,h);
 for(let i=0;i<1400;i++){const x=Math.random()*w,y=Math.random()*h,rad=3+Math.random()*(w/14),a=Math.random()*.07,dk=Math.random()<.55;c.fillStyle=dk?`rgba(28,26,23,${a})`:`rgba(255,248,236,${a*.8})`;c.beginPath();c.arc(x,y,rad,0,7);c.fill()}
 for(let i=0;i<40;i++){const x=Math.random()*w,len=h*(.2+Math.random()*.8);const gr=c.createLinearGradient(0,0,0,len);gr.addColorStop(0,'rgba(20,18,14,.18)');gr.addColorStop(1,'rgba(20,18,14,0)');c.fillStyle=gr;c.fillRect(x,0,1+Math.random()*4,len)}
 for(let i=0;i<w*h/40;i++){const v=Math.random();c.fillStyle=`rgba(15,15,15,${v*.3})`;c.fillRect(Math.random()*w,Math.random()*h,1,1);g.fillStyle=gry(.3+Math.random()*.5);g.fillRect(Math.random()*w,Math.random()*h,2,2)}
 const jw=Math.max(3,w/300);c.fillStyle='rgba(12,11,10,.9)';c.fillRect(0,0,w,jw);c.fillRect(0,0,jw,h);g.fillStyle='#000';g.fillRect(0,0,w,jw+2);g.fillRect(0,0,jw+2,h);
 for(const [x,y] of [[w*.25,jw*4],[w*.75,jw*4],[jw*5,h*.3],[jw*5,h*.7]]){c.fillStyle='rgba(10,10,10,.85)';c.fillRect(x-w/90,y-h/90,w/45,h/45);g.fillStyle='#000';g.fillRect(x-w/90,y-h/90,w/45,h/45)}
 return {map:T(C),normalMap:T(nrm(H,2.5),{srgb:false})}}
function brushedTex(px,base='#a7adb5',amt=1){const C=cv(px,px),c=C.getContext('2d');c.fillStyle=base;c.fillRect(0,0,px,px);for(let i=0;i<px*3;i++){const y=Math.random()*px;c.fillStyle=Math.random()<.5?`rgba(255,255,255,${Math.random()*.12*amt})`:`rgba(0,0,0,${Math.random()*.1*amt})`;c.fillRect(0,y,px,1)}return T(C)}
function rubberTex(px,base){const C=cv(px,px),H=cv(px,px),c=C.getContext('2d'),h=H.getContext('2d');c.fillStyle=base;c.fillRect(0,0,px,px);
 for(let i=0;i<px*px/14;i++){const s=Math.random();c.fillStyle=s<.4?shade(base,1.35):s<.75?shade(base,.7):shade(base,1.7);c.fillRect(Math.random()*px,Math.random()*px,1.6,1.6)}
 h.fillStyle='#808080';h.fillRect(0,0,px,px);for(let i=0;i<px*px/40;i++){h.fillStyle=gry(Math.random());h.fillRect(Math.random()*px,Math.random()*px,2,2)}
 return {map:T(C),normalMap:T(nrm(H,.8),{srgb:false})}}
function moquetteTex(px,base,a,b){const C=cv(px,px),c=C.getContext('2d');c.fillStyle=base;c.fillRect(0,0,px,px);const n=16,s=px/n;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){if((x+y)%4===0){c.fillStyle=a;c.fillRect(x*s+s*.3,y*s+s*.3,s*.4,s*.4)}else if((x*3+y)%7===0){c.fillStyle=b;c.fillRect(x*s+s*.43,y*s+s*.1,s*.14,s*.8)}}
 noise(c,px,px,.18,px*px/2);return {map:T(C)}}
function laminateTex(px){const C=cv(px,px),c=C.getContext('2d');c.fillStyle='#e6e7e9';c.fillRect(0,0,px,px);noise(c,px,px,.05,px*px/3);return T(C)}

const wallT=tiles({px:Q,tw:Q/8,th:Q/16,gw:Math.max(2,Q/340),brick:true,base:TS.tile,jit:.035,grout:TS.grout,rough:.1,groutRough:.85,bevel:Math.max(3,Math.round(Q/170)),ns:4});
const crossT=tiles({px:Q/2,tw:Q/8,th:Q/16,gw:2,brick:true,base:TS.cross||TS.tile,jit:.05,grout:TS.grout,rough:.14,groutRough:.85,bevel:2,ns:3});
const floorT=tiles({px:Q,tw:Q/4,th:Q/4,gw:Math.max(2,Q/340),base:TS.floor,jit:.05,grout:shade(TS.floor,.6),rough:.22,groutRough:.8,bevel:2,ns:3,speck:Q*Q/80,cloud:'92,86,78'});
const dadoT=tiles({px:Q/2,tw:Q/4,th:Q/8,gw:2,base:'#3b3d42',jit:.06,grout:'#1f2024',rough:.16,groutRough:.8,bevel:2,ns:3,speck:Q*Q/300});
const tacT=tactileTex(Q/2),slT=slatTex(Q/2,TS.ceiling),conT=concreteTex(Q,Q/2),brushed=brushedTex(256),rubT=rubberTex(Q/2,TC.floor),lamT=laminateTex(256);
const moqT=TC.seatStyle==='bench'?moquetteTex(Q/2,TC.seat,TC.seatA,TC.seatB):null;

/* ---------- materials ---------- */
const std=o=>new THREE.MeshStandardMaterial(o),phys=o=>new THREE.MeshPhysicalMaterial(o);
const M={
 wall:std({...wallT,normalScale:new THREE.Vector2(.7,.7)}),
 cross:std({...crossT,normalScale:new THREE.Vector2(.6,.6)}),
 floor:std({...floorT,normalScale:new THREE.Vector2(.45,.45)}),
 dado:std({...dadoT}),
 tactile:std({...tacT,roughness:.55}),
 ceil:std({...slT,roughness:.45,metalness:.55}),
 bulk:std({color:0x2a2d32,roughness:.55,metalness:.45}),
 edgeFace:std({color:0x3a3a38,roughness:.95}),
 trackbed:std({color:0x1b1a18,roughness:1}),
 lum:std({color:0xffffff,emissive:0xfff3e2,emissiveIntensity:2.6,roughness:.4}),
 down:std({color:0xffffff,emissive:0xffefd6,emissiveIntensity:3.2,roughness:.4}),
 steel:std({map:brushed,color:0xd5d9de,metalness:.9,roughness:.26}),
 frame:std({color:0x17191d,metalness:.55,roughness:.38}),
 bezel:phys({color:0x050607,metalness:.3,roughness:.12,clearcoat:1}),
 psdGlass:phys({color:0xd9e8ee,transparent:true,opacity:.14,roughness:.04,depthWrite:false,side:THREE.DoubleSide,envMapIntensity:1.4}),
 col:std({map:brushed,color:0xe4e6e9,metalness:.85,roughness:.3}),
 red:std({color:0xb0251c,roughness:.42,metalness:.15}),
 dome:phys({color:0x0b0c0f,roughness:.06,metalness:.25,clearcoat:1}),
 concrete:std({...conT,roughness:.92,side:THREE.BackSide}),
 walkway:std({color:0x8c8982,roughness:.95}),
 yellow:std({color:0xe2ae16,roughness:.55}),
 cable:std({color:0x121316,roughness:.6}),
 bracket:std({color:0x6c7077,metalness:.7,roughness:.45}),
 tlamp:std({color:0xffffff,emissive:0xffcf8e,emissiveIntensity:5}),
 green:std({color:0x00110a,emissive:0x2bff72,emissiveIntensity:4}),
 /* car */
 lam:std({map:lamT,color:new THREE.Color(TC.wall),roughness:.5}),
 carFloor:std({...rubT,roughness:.78}),
 seat:TC.seatStyle==='bench'?std({...moqT,roughness:1}):std({color:new THREE.Color(TC.seat),roughness:.32,metalness:.02}),
 carDark:std({color:0x2b2f36,roughness:.6,metalness:.3}),
 pole:std({color:new THREE.Color(TC.poles),metalness:1,roughness:.24,envMapIntensity:.55}),
 rubber:std({color:0x101113,roughness:.9}),
 leaf:std({color:new THREE.Color(mixHex(TC.body,'#aeb4bc',.5)),metalness:.55,roughness:.42}),
 glass:phys({color:0x8d99a1,transparent:true,opacity:.16,roughness:.05,metalness:.85,depthWrite:false,side:THREE.DoubleSide,envMapIntensity:1.2}),
 ceilCar:std({color:new THREE.Color(mixHex(TC.wall,'#ffffff',.25)),roughness:.6,side:THREE.DoubleSide}),
 carLight:std({color:0xffffff,emissive:new THREE.Color(LT),emissiveIntensity:2.0}),
 alu:std({color:0xb9bec5,metalness:.9,roughness:.35}),
 doorLED:std({color:0x111111,emissive:0xff9a1a,emissiveIntensity:0}),
 btnRing:std({color:0x0a2a14,emissive:0x2bd66a,emissiveIntensity:1.6}),
 body:std({map:brushedTex(256,'#c9ced5',.6),color:new THREE.Color(TC.body),metalness:.55,roughness:.38}),
 stripe:std({color:new THREE.Color(STRIPE),roughness:.4,metalness:.1}),
 roof:std({color:new THREE.Color(mixHex(TC.body,'#5b6068',.45)),metalness:.4,roughness:.5,side:THREE.DoubleSide}),
 shellGlass:std({color:0x1a1f25,emissive:new THREE.Color(mixHex(LT,'#8a939d',.55)),emissiveIntensity:.38,roughness:.08,metalness:.4}),
 gangway:std({color:0x111214,roughness:.95}),
 led:TC.led?std({color:0x000000,emissive:new THREE.Color(TC.led),emissiveIntensity:2.2}):null
};
const bandMats={};const bandMat=c=>bandMats[c]||(bandMats[c]=std({...wallT,color:new THREE.Color(c).lerp(new THREE.Color('#ffffff'),.12),normalScale:new THREE.Vector2(.7,.7)}));

/* ---------- canvas art ---------- */
const accOf=s=>onDark(s.band);
function drawSign(s,i){const w=mob?1280:2048,h=Math.round(w*.302),k=w/2048,c=cv(w,h),g=c.getContext('2d');
 const bg=g.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#20252d');bg.addColorStop(.55,'#161a20');bg.addColorStop(1,'#101317');g.fillStyle=bg;g.fillRect(0,0,w,h);
 g.fillStyle='rgba(255,255,255,.07)';g.fillRect(0,0,w,5*k);const bar=26*k;g.fillStyle=LINE;g.fillRect(0,h-bar,w,bar);
 const cy=(h-bar)/2,cx=200*k,R=126*k;g.beginPath();g.arc(cx,cy,R,0,Math.PI*2);g.lineWidth=48*k;g.strokeStyle=LINE;g.stroke();
 g.fillStyle='#fff';setF(g,700,86*k,FM);g.textAlign='center';g.textBaseline='middle';g.fillText(String(i).padStart(2,'0'),cx,cy+4*k);
 g.textAlign='left';g.textBaseline='alphabetic';const X=400*k,maxW=w-X-80*k,TT=up(s.t);
 let px=212*k;setF(g,800,px,FX,'condensed');let lines=[TT];
 if(g.measureText(TT).width>maxW){lines=splitTwo(g,TT);px=150*k;setF(g,800,px,FX,'condensed')}
 while(Math.max(...lines.map(l=>g.measureText(l).width))>maxW&&px>64*k){px-=3*k;setF(g,800,px,FX,'condensed')}
 const ps=54*k,lh=px*.92,blockH=lines.length*lh+(s.post?ps*1.4:0);const y=cy-blockH/2+px*.8;
 g.fillStyle='#fff';lines.forEach((l,j)=>g.fillText(l,X,y+j*lh));const py=y+(lines.length-1)*lh+ps*1.5;
 setF(g,700,48*k,FM);const yr=up(s.yr),yw=yr?g.measureText(yr).width+40*k:0;
 setF(g,600,ps,FX);g.fillStyle='#c6cbd2';g.fillText(trunc(g,s.post,maxW-yw),X+4*k,py);
 setF(g,700,48*k,FM);g.fillStyle=onDark(LINE);g.textAlign='right';g.fillText(yr,w-72*k,py);g.textAlign='left';return c}

/* screen pages: 'arr' (arrival or entry), 'img' (photo), 0..n-1 (details) */
const pagesOf=s=>s.hero?['arr']:['arr'].concat(s.img?['img']:[],s.r.length?s.r.map((_,j)=>j):[]);
function drawScreen(c,s,i,page){const w=c.width,h=c.height,k=w/1280,g=c.getContext('2d');g.textAlign='left';g.textBaseline='alphabetic';
 const bg=g.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#0d1118');bg.addColorStop(1,'#161c26');g.fillStyle=bg;g.fillRect(0,0,w,h);
 const acc=accOf(s),nxt=ST[i+1],pic=imgOK(s);
 const header=(dark)=>{g.fillStyle=s.band;g.fillRect(0,0,w,12*k);setF(g,600,24*k,FM);g.fillStyle=dark?'rgba(255,255,255,.85)':'#8d96a3';
  g.fillText(trunc(g,`${up(LNAME)}  ·  ${s.hero?up(LBL.platform||'Platform 1'):up(LBL.station||'Station')+' '+String(i).padStart(2,'0')}`,w*.6),56*k,66*k);g.textAlign='right';g.fillText(clockTxt(),w-56*k,66*k);g.textAlign='left'};
 if(page==='img'&&pic){drawCover(g,pic,0,0,w,h);const gr=g.createLinearGradient(0,h*.55,0,h);gr.addColorStop(0,'rgba(6,8,12,0)');gr.addColorStop(1,'rgba(6,8,12,.86)');g.fillStyle=gr;g.fillRect(0,0,w,h);
  const tg=g.createLinearGradient(0,0,0,110*k);tg.addColorStop(0,'rgba(6,8,12,.7)');tg.addColorStop(1,'rgba(6,8,12,0)');g.fillStyle=tg;g.fillRect(0,0,w,110*k);header(true);
  setF(g,800,64*k,FX,'condensed');g.fillStyle='#fff';g.fillText(trunc(g,up(s.t),w-112*k),56*k,h-(s.cap?110:64)*k);
  if(s.cap){setF(g,500,32*k,FX);g.fillStyle='#dfe4ea';g.fillText(trunc(g,s.cap,w-112*k),56*k,h-56*k)}return}
 header(false);
 if(page==='arr'||page==='img'){
  const split=pic?Math.round(w*.4):0,maxW=w-112*k-split;
  if(pic){drawCover(g,pic,w-split,12*k,split,h-12*k);const gr=g.createLinearGradient(w-split,0,w-split+90*k,0);gr.addColorStop(0,'rgba(13,17,24,1)');gr.addColorStop(1,'rgba(13,17,24,0)');g.fillStyle=gr;g.fillRect(w-split,12*k,90*k,h)}
  if(s.hero){
   setF(g,700,26*k,FM);g.fillStyle=acc;g.fillText(up(LBL.welcome||'Welcome aboard'),56*k,146*k);
   const TT=up(s.t);let px=88*k;setF(g,800,px,FX,'condensed');while(g.measureText(TT).width>maxW&&px>40*k){px-=2*k;setF(g,800,px,FX,'condensed')}
   g.fillStyle='#fff';g.fillText(TT,52*k,226*k);
   const IL=mob?4:3;let ip=(mob?72:58)*k;setF(g,600,ip,FX);while(wrap(g,s.intro,56*k,0,maxW,ip*1.18,9,true)>IL&&ip>28*k){ip-=2*k;setF(g,600,ip,FX)}
   g.fillStyle='#e9edf2';wrap(g,s.intro,56*k,226*k+ip*1.45,maxW,ip*1.18,IL);
   g.fillStyle='rgba(255,255,255,.1)';g.fillRect(56*k,h-104*k,w-112*k-split,2*k);
   setF(g,600,22*k,FM);g.fillStyle='#8d96a3';g.fillText(trunc(g,`${NS-1} ${up(LBL.stations||'Stations')}  ·  ${up(LBL.scrollToBoard||'Scroll to board')}  ↓`,maxW),56*k,h-56*k);return}
  setF(g,700,26*k,FM);g.fillStyle=acc;g.fillText(up(LBL.arrivedAt||'You have arrived at'),56*k,148*k);
  const TT=up(s.t);let px=96*k;setF(g,800,px,FX,'condensed');let lines=[TT];if(g.measureText(TT).width>maxW){lines=splitTwo(g,TT);px=80*k;setF(g,800,px,FX,'condensed')}
  while(Math.max(...lines.map(l=>g.measureText(l).width))>maxW&&px>40*k){px-=2*k;setF(g,800,px,FX,'condensed')}
  g.fillStyle='#fff';lines.forEach((l,j)=>g.fillText(l,52*k,236*k+j*px*.95));let y=236*k+(lines.length-1)*px*.95;
  setF(g,500,34*k,FX);g.fillStyle='#c3cad3';const nl=wrap(g,s.org,56*k,y+64*k,maxW,44*k,2);
  setF(g,700,30*k,FM);g.fillStyle=acc;g.fillText(up(s.yr),56*k,y+64*k+nl*44*k+28*k);
  g.fillStyle='rgba(255,255,255,.1)';g.fillRect(56*k,h-104*k,w-112*k-split,2*k);
  const more=pagesOf(s).length-1;setF(g,600,22*k,FM);g.fillStyle='#8d96a3';g.fillText(trunc(g,more?`${s.r.length?s.r.length+' '+up(s.label):''}${s.r.length&&s.img?'  ·  ':''}${s.img&&!s.r.length?up(LBL.photo||'Photo'):''}  ·  ${up(LBL.keepScrolling||'Keep scrolling')}`.replace(/^ {2}· {2}/,''):'',maxW),56*k,h-56*k);
  return}
 /* details page */
 const n=Math.max(1,s.r.length),j=page;
 setF(g,700,24*k,FM);g.fillStyle=acc;g.fillText(trunc(g,up(s.label)+'  ·  '+up(s.t),w-112*k),56*k,140*k);
 const TX=(mob?250:300)*k,TW=w-TX-60*k;let tp=(mob?76:62)*k;setF(g,700,tp,FX);while(wrap(g,s.r[j]||'',TX,0,TW,tp*1.23,9,true)>4&&tp>34*k){tp-=2*k;setF(g,700,tp,FX)}
 const nl=Math.min(4,wrap(g,s.r[j]||'',TX,0,TW,tp*1.23,9,true)),mid=(170*k+(h-130*k))/2,y0=mid-(nl*tp*1.23)/2+tp*.82;
 setF(g,800,(mob?180:210)*k,FX,'condensed');g.fillStyle='rgba(255,255,255,.1)';g.fillText(String(j+1).padStart(2,'0'),44*k,mid+75*k);
 setF(g,700,tp,FX);g.fillStyle='#fff';wrap(g,s.r[j]||'',TX,y0,TW,tp*1.23,4);
 for(let m=0;m<n;m++){g.fillStyle=m<=j?acc:'rgba(255,255,255,.16)';g.fillRect(56*k+m*124*k,h-118*k,108*k,8*k)}
 setF(g,600,22*k,FM);g.fillStyle='#8d96a3';g.fillText(trunc(g,nxt?up(LBL.nextStation||'Next station')+'  →  '+up(nxt.t):up(LBL.terminus||'Terminus · thank you for riding'),w-112*k),56*k,h-56*k)}
function drawPoster(i){const w=mob?384:576,h=Math.round(w*1.375),k=w/576,c=cv(w,h),g=c.getContext('2d');
 g.fillStyle='#f6f5f1';g.fillRect(0,0,w,h);g.fillStyle='#121417';g.fillRect(0,0,w,88*k);setF(g,800,34*k,FX,'condensed');g.fillStyle='#fff';g.fillText(trunc(g,up(LNAME)+'  ·  '+up(LBL.routeMap||'Route map'),w-60*k),30*k,58*k);
 const top=140*k,bot=h-56*k,x=72*k,f=NS>10?.82:1;g.fillStyle=LINE;g.fillRect(x-7*k,top,14*k,bot-top);
 ST.forEach((s,j)=>{const y=top+(bot-top)*j/Math.max(1,NS-1),me=j===i;g.beginPath();g.arc(x,y,(me?18:12)*k*f,0,7);g.fillStyle='#fff';g.fill();g.lineWidth=6*k*f;g.strokeStyle=me?'#121417':LINE;g.stroke();
  setF(g,me?800:600,(me?25:21)*k*f,FX);g.fillStyle=me?'#121417':'#3a3f47';g.fillText(trunc(g,s.t,w-140*k),x+34*k,y+3*k);
  setF(g,600,14*k*f,FM);g.fillStyle='#7b818b';g.fillText(trunc(g,String(j).padStart(2,'0')+'  '+up(s.yr),w-140*k),x+34*k,y+23*k*f);
  if(me){setF(g,700,14*k,FM);g.fillStyle='#d8382a';g.textAlign='right';g.fillText(up(LBL.youAreHere||'You are here'),w-22*k,y-12*k);g.textAlign='left'}});
 return c}
function drawPID(i){const cols=160,rows=22,cell=mob?5:7,sm=cv(cols,rows),sg=sm.getContext('2d');sg.fillStyle='#000';sg.fillRect(0,0,cols,rows);sg.fillStyle='#fff';sg.font=`700 10px ${FM}`;sg.textBaseline='top';
 const nx=ST[i+1];sg.fillText(nx?'1  '+up(nx.t).slice(0,22):up(LBL.terminates||'This train terminates').slice(0,26),1,0);sg.fillText(nx?up(LBL.nextTrain||'Next train').slice(0,16):'',1,11);sg.textAlign='right';sg.fillText(nx?up(LBL.due||'Due'):clockTxt().slice(0,5),cols-1,11);
 const d=sg.getImageData(0,0,cols,rows).data,c=cv(cols*cell,rows*cell),g=c.getContext('2d');g.fillStyle='#040302';g.fillRect(0,0,c.width,c.height);
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const on=d[(y*cols+x)*4]>110;g.fillStyle=on?'#ffb43a':'#261707';g.beginPath();g.arc(x*cell+cell/2,y*cell+cell/2,cell*.37,0,7);g.fill()}return c}
function drawExit(){const c=cv(512,128),g=c.getContext('2d');g.fillStyle='#0c7a3f';g.fillRect(0,0,512,128);setF(g,800,74,FX,'condensed');g.fillStyle='#fff';g.textBaseline='middle';g.fillText(trunc(g,up(LBL.exit||'Exit'),170),150,68);
 g.lineWidth=12;g.strokeStyle='#fff';g.beginPath();g.moveTo(40,64);g.lineTo(110,64);g.moveTo(84,36);g.lineTo(112,64);g.lineTo(84,92);g.stroke();setF(g,600,28,FM);g.fillText(trunc(g,up(LBL.wayOut||'Way out'),170),330,68);return c}
function drawLCD(c,mode,i){const w=c.width,h=c.height,k=w/1280,g=c.getContext('2d'),s=ST[i];g.textAlign='left';g.textBaseline='alphabetic';
 g.fillStyle='#0d1015';g.fillRect(0,0,w,h);const LW=340*k;g.fillStyle=LINE;g.fillRect(0,0,LW,h);
 setF(g,700,30*k,FM);g.fillStyle='#fff';g.fillText(trunc(g,up(mode==='this'?LBL.thisStation||'This station':mode==='arr'?LBL.arriving||'Arriving':LBL.nextStation||'Next station'),LW-50*k),30*k,64*k);
 setF(g,800,170*k,FX,'condensed');g.fillText(String(i).padStart(2,'0'),26*k,262*k);setF(g,600,24*k,FM);g.fillText(trunc(g,up(LNAME),LW-50*k),30*k,h-36*k);
 const X=LW+44*k,maxW=w-X-44*k,TT=up(s.t);let px=108*k;setF(g,800,px,FX,'condensed');while(g.measureText(TT).width>maxW&&px>40*k){px-=2*k;setF(g,800,px,FX,'condensed')}
 g.fillStyle='#fff';g.fillText(TT,X,150*k);setF(g,600,34*k,FX);g.fillStyle='#aab2bd';g.fillText(trunc(g,s.post,maxW),X,206*k);
 const y=290*k,x0=X+10*k,x1=w-56*k;g.fillStyle='#2b3139';g.fillRect(x0,y-4*k,x1-x0,8*k);g.fillStyle=LINE;g.fillRect(x0,y-4*k,(x1-x0)*i/Math.max(1,NS-1),8*k);
 for(let j=0;j<NS;j++){const x=x0+(x1-x0)*j/Math.max(1,NS-1);g.beginPath();g.arc(x,y,(j===i?17:9)*k,0,7);g.fillStyle=j<=i?LINE:'#2b3139';g.fill();if(j===i){g.lineWidth=6*k;g.strokeStyle='#fff';g.stroke()}}
 setF(g,700,24*k,FM);g.fillStyle='#ffb43a';g.textAlign='right';g.fillText(trunc(g,up(mode==='arr'?LBL.doorsRight||'Doors open on the right':mode==='this'?LBL.doorsOpen||'Doors open · mind the gap':mode==='closing'?LBL.doorsClosing||'Doors closing':''),maxW),w-44*k,h-34*k);g.textAlign='left'}
const ADS=(J.ads||[]).filter(a=>a&&(a.title||a.text));
function adCard(a,w,h,k,g){const bgc=a.bg||LINE,fg=a.fg||(lum(bgc)>.6?'#121417':'#ffffff');g.fillStyle=bgc;g.fillRect(0,0,w,h);return fg}
function drawAd(j){const c=cv(1024,280),g=c.getContext('2d');g.textBaseline='alphabetic';
 if(ADS.length){const a=ADS[j%ADS.length],fg=adCard(a,1024,280,1,g);setF(g,800,70,FX,'condensed');g.fillStyle=fg;g.fillText(trunc(g,a.title||'',930),48,110);setF(g,500,30,FX);g.fillText(trunc(g,a.text||'',930),50,166);setF(g,700,28,FM);g.globalAlpha=.85;g.fillText(trunc(g,a.cta||'',930),50,230);g.globalAlpha=1;return c}
 const kind=j%3;g.fillStyle=kind===1?'#f6f5f1':'#121417';g.fillRect(0,0,1024,280);const fg=kind===1?'#121417':'#ffffff';
 if(kind===0){setF(g,800,66,FX,'condensed');g.fillStyle=fg;g.fillText(trunc(g,up(LNAME),930),48,110);setF(g,500,30,FX);g.fillStyle='#c9ced5';g.fillText(trunc(g,`${NS-1} ${LBL.stations||'stations'}  ·  ${ST[1]?ST[1].t:''} → ${ST[NS-1].t}`,930),50,166);g.fillStyle=LINE;g.fillRect(50,206,140,10)}
 else if(kind===1){setF(g,800,64,FX,'condensed');g.fillStyle=fg;g.fillText(trunc(g,J.title||'',930),48,110);setF(g,500,30,FX);g.fillText(trunc(g,J.subtitle||'',930),50,166);g.fillStyle=LINE;g.fillRect(50,206,140,10)}
 else{setF(g,800,66,FX,'condensed');g.fillStyle=fg;g.fillText(trunc(g,LBL.mindTheGap||'Please mind the gap',930),48,110);setF(g,500,30,FX);g.fillStyle='#c9ced5';g.fillText(trunc(g,LBL.holdOn||'Hold the handrail while the train is moving.',930),50,166);g.fillStyle='#e2ae16';g.fillRect(50,206,140,10)}
 return c}
function drawXAd(i){const w=mob?640:1024,h=Math.round(w*.625),k=w/1024,c=cv(w,h),g=c.getContext('2d');g.textBaseline='alphabetic';const s=ST[i];
 if(ADS.length){const a=ADS[i%ADS.length],fg=adCard(a,w,h,k,g);g.globalAlpha=.08;g.fillStyle=fg;for(let r=0;r<6;r++){g.beginPath();g.arc(w*.86,h*.2,(60+r*70)*k,0,7);g.lineWidth=18*k;g.strokeStyle=fg;g.stroke()}g.globalAlpha=1;
  if(a.image){const o=getImg(a.image);if(o&&o.ok){drawCover(g,o.el,w*.58,0,w*.42,h)}}
  const tw=a.image?w*.52:w-128*k;setF(g,700,26*k,FM);g.fillStyle=fg;g.globalAlpha=.85;g.fillText(trunc(g,up(a.kicker||''),tw),64*k,92*k);g.globalAlpha=1;
  setF(g,800,96*k,FX,'condensed');g.fillStyle=fg;const nl=wrap(g,a.title||'',60*k,236*k,tw,100*k,2);
  setF(g,500,32*k,FX);wrap(g,a.text||'',64*k,236*k+nl*100*k-8*k,tw,40*k,2);setF(g,700,30*k,FM);g.fillText(trunc(g,a.cta||'',tw),64*k,h-56*k);return c}
 const pic=imgOK(s);
 if(pic){g.fillStyle='#0d1015';g.fillRect(0,0,w,h);drawCover(g,pic,0,0,w,h);const gr=g.createLinearGradient(0,h*.6,0,h);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.7)');g.fillStyle=gr;g.fillRect(0,0,w,h);
  setF(g,700,30*k,FM);g.fillStyle='#fff';g.fillText(trunc(g,up(s.cap||s.t),w-120*k),56*k,h-48*k);return c}
 g.fillStyle='#121417';g.fillRect(0,0,w,h);g.fillStyle=LINE;g.fillRect(0,0,w,18*k);setF(g,700,26*k,FM);g.fillStyle='#8d96a3';g.fillText(up(LNAME),64*k,96*k);
 setF(g,800,96*k,FX,'condensed');g.fillStyle='#fff';wrap(g,J.title||s.t,60*k,226*k,w-128*k,98*k,2);setF(g,500,32*k,FX);g.fillStyle='#c9ced5';wrap(g,J.intro||'',64*k,h-150*k,w-128*k,42*k,2);
 return c}

/* ---------- instancing helper ---------- */
const o3=new THREE.Object3D();
function inst(geo,mat,list,scene=world){if(!list.length)return null;const m=new THREE.InstancedMesh(geo,mat,list.length);
 list.forEach((p,i)=>{o3.position.set(p[0],p[1],p[2]);o3.rotation.set(p[3]||0,p[4]||0,p[5]||0);o3.scale.set(p[6]??1,p[7]??1,p[8]??1);o3.updateMatrix();m.setMatrixAt(i,o3.matrix)});
 m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();scene.add(m);return m}

/* ---------- stations ---------- */
const TLS=8,FL=1.1,D=240,HL=48,EYE=1.62,BW=7.4,SGY=4.05,SCY=2.45,ZX=-3.6;/* ZX: cross-track wall */
const SX=i=>i*D;
const L={lum:[],down:[],glass:[],post:[],rail:[],sill:[],leafPost:[],col:[],colBase:[],benchS:[],benchL:[],bin:[],cab:[],dome:[],exit:[],exitBox:[],pidBox:[],rod:[],frameRep:[],ring:[],walk:[],wedge:[],cable:[],bracket:[],handrail:[],tlamp:[],sigBox:[],sigG:[],tExit:[],xFrame:[]};
const DOORC=[-26.5,-20,-13.5,-6.5,0,6.5,13.5,20,26.5],OURD=[-6.5,0,6.5],ZP=1.8,PH=1.46;
const PD=BW-1.6,CD=BW-ZX,G={floor:uvs(new THREE.PlaneGeometry(2*HL,PD),2*HL/2.4,PD/2.4),edge:new THREE.PlaneGeometry(2*HL,FL),tac:uvs(new THREE.PlaneGeometry(2*HL,.3),2*HL/.6,.5),
 wall:uvs(new THREE.PlaneGeometry(2*HL,5.4-FL-.35),2*HL/1.2,(5.4-FL-.35)/1.2),dado:uvs(new THREE.PlaneGeometry(2*HL,.35),2*HL/1.2,.35/1.2),band:uvs(new THREE.PlaneGeometry(2*HL,.3),2*HL/1.2,.3/1.2),
 xwall:uvs(new THREE.PlaneGeometry(2*HL,5.4),2*HL/1.2,5.4/1.2),track:new THREE.PlaneGeometry(2*HL,1.6-ZX),
 ceil:uvs(new THREE.PlaneGeometry(2*HL,CD),2*HL,CD),bulk:new THREE.BoxGeometry(2*HL,.85,1.2),sign:new THREE.PlaneGeometry(4.4,1.3),signFrame:new THREE.BoxGeometry(4.58,1.46,.14),
 screen:new THREE.PlaneGeometry(3.0,1.6875),bez:new RoundedBoxGeometry(3.16,1.85,.09,2,.03),poster:new THREE.PlaneGeometry(1.5,2.06),posterFrame:new THREE.BoxGeometry(1.62,2.18,.05),xad:new THREE.PlaneGeometry(2.4,1.5),xadFrame:new THREE.BoxGeometry(2.52,1.62,.07),
 pid:new THREE.PlaneGeometry(1.56,.215),exitF:new THREE.PlaneGeometry(1.0,.25)};
const stations=[];
const exitTex=T(drawExit(),{wrap:false});const exitMat=std({map:exitTex,emissive:0xffffff,emissiveMap:exitTex,emissiveIntensity:1.6});
const glow=(t,v)=>std({map:t,emissive:0xffffff,emissiveMap:t,emissiveIntensity:v,roughness:.4});
for(let i=0;i<NS;i++){const x0=SX(i),s=ST[i];
 const add=(geo,mat,p,r=[0,0,0])=>{const m=new THREE.Mesh(geo,mat);m.position.set(x0+p[0],p[1],p[2]);m.rotation.set(r[0],r[1],r[2]);world.add(m);return m};
 add(G.floor,M.floor,[0,FL,(1.6+BW)/2],[-Math.PI/2,0,0]);
 add(G.edge,M.edgeFace,[0,FL/2,1.6],[0,Math.PI,0]);
 add(G.track,M.trackbed,[0,.02,(1.6+ZX)/2],[-Math.PI/2,0,0]);
 add(G.tac,M.tactile,[0,FL+.003,2.28],[-Math.PI/2,0,0]);
 add(G.wall,M.wall,[0,FL+.35+(5.4-FL-.35)/2,BW],[0,Math.PI,0]);
 add(G.dado,M.dado,[0,FL+.175,BW],[0,Math.PI,0]);
 add(G.band,bandMat(s.band),[0,FL+.62,BW-.004],[0,Math.PI,0]);
 add(G.xwall,M.cross,[0,2.7,ZX]);
 add(G.ceil,M.ceil,[0,5.4,(BW+ZX)/2],[Math.PI/2,0,0]);
 add(G.bulk,M.bulk,[0,4.975,2.05]);
 for(const z of[3.6,6.0])for(let x=-HL+2;x<=HL-2;x+=3)L.lum.push([x0+x,5.37,z]);
 for(let x=-HL+2;x<=HL-2;x+=4)L.lum.push([x0+x,5.37,-1.2]);
 for(let x=-HL+1.2;x<HL;x+=2.4)L.down.push([x0+x,4.546,2.05]);
 const edges=[-34];DOORC.forEach(d=>edges.push(d-1.12,d+1.12));edges.push(34);
 for(let k=0;k<edges.length;k+=2){const a=edges[k],b=edges[k+1],len=b-a,n=Math.max(1,Math.round(len/1.6)),pw=len/n;
  for(let p=0;p<n;p++)L.glass.push([x0+a+pw*(p+.5),FL+.1+PH/2,ZP,0,0,0,pw-.07,PH-.1,1]);
  for(let p=0;p<=n;p++)L.post.push([x0+a+pw*p,FL+.06+PH/2,ZP]);
  L.rail.push([x0+(a+b)/2,FL+PH+.1,ZP,0,0,0,len,1,1]);L.sill.push([x0+(a+b)/2,FL+.05,ZP,0,0,0,len,1,1])}
 DOORC.forEach(d=>{if(OURD.includes(d))return;for(const sg of[-1,1]){L.glass.push([x0+d+sg*.55,FL+.12+PH/2,ZP,0,0,0,1.0,PH-.16,1]);L.leafPost.push([x0+d+sg*.06,FL+.1+PH/2,ZP])}});
 /* name sign, platform screen, route map and lightbox on the back wall */
 const signTex=T(drawSign(s,i),{wrap:false});const signMat=std({map:signTex,emissive:0xffffff,emissiveMap:signTex,emissiveIntensity:.8,roughness:.35});
 add(G.signFrame,M.frame,[0,SGY,BW-.07]);add(G.sign,signMat,[0,SGY,BW-.142],[0,Math.PI,0]);
 const reps=[-40,-27,-14,14,27,40];reps.forEach(x=>L.frameRep.push([x0+x,SGY,BW-.07,0,0,0,.72,.72,1]));
 inst(G.sign,signMat,reps.map(x=>[x0+x,SGY,BW-.122,0,Math.PI,0,.72,.72,1]));
 /* the cross-track wall repeats the name, as real stations do */
 const xreps=[-30,-10,10,30];xreps.forEach(x=>L.xFrame.push([x0+x,3.1,ZX+.07,0,0,0,.62,.62,1]));inst(G.sign,signMat,xreps.map(x=>[x0+x,3.1,ZX+.142,0,0,0,.62,.62,1]));
 const scC=cv(mob?1024:1280,mob?576:720);drawScreen(scC,s,i,'arr');const scT=T(scC,{wrap:false});const scMat=std({map:scT,emissive:0xffffff,emissiveMap:scT,emissiveIntensity:.72,roughness:.3});
 add(G.bez,M.bezel,[0,SCY,BW-.045]);add(G.screen,scMat,[0,SCY,BW-.092],[0,Math.PI,0]);
 const poT=T(drawPoster(i),{wrap:false});
 add(G.posterFrame,M.steel,[-3.4,2.55,BW-.025]);add(G.poster,glow(poT,.35),[-3.4,2.55,BW-.052],[0,Math.PI,0]);
 const xaC=drawXAd(i),xaT=T(xaC,{wrap:false});add(G.xadFrame,M.steel,[3.55,2.6,BW-.035]);add(G.xad,glow(xaT,.5),[3.55,2.6,BW-.072],[0,Math.PI,0]);
 const reXA=()=>{const n=drawXAd(i);xaC.getContext('2d').drawImage(n,0,0);xaT.needsUpdate=true};
 if(!ADS.length&&s.img)getImg(s.img,reXA);ADS.forEach(a=>a.image&&getImg(a.image,reXA));
 const pidT=T(drawPID(i),{wrap:false});const pidMat=glow(pidT,2);
 for(const x of[-11,11]){L.pidBox.push([x0+x,4.25,2.3]);L.rod.push([x0+x-.6,4.47,2.3]);L.rod.push([x0+x+.6,4.47,2.3]);add(G.pid,pidMat,[x,4.25,2.229],[0,Math.PI,0])}
 for(const x of[-22,22]){L.exitBox.push([x0+x,4.3,2.3]);L.exit.push([x0+x,4.3,2.235,0,Math.PI,0])}
 for(const x of[-36,-18,18,36]){L.col.push([x0+x,FL+2.15,BW-1.5]);L.colBase.push([x0+x,FL+.06,BW-1.5])}
 for(const x of[-9.6,9.6,-31,31]){L.benchS.push([x0+x,FL+.46,BW-.48]);L.benchL.push([x0+x-.8,FL+.23,BW-.45]);L.benchL.push([x0+x+.8,FL+.23,BW-.45])}
 for(const x of[-7.2,7.2])L.bin.push([x0+x,FL+.37,BW-.35]);
 for(const x of[-29,29])L.cab.push([x0+x,FL+1.25,BW-.08]);
 for(const x of[-16,16,-4,4])L.dome.push([x0+x,4.548,2.25]);
 const S={x0,scC,scT,page:null,pages:pagesOf(s)};stations.push(S);
 if(s.img)getImg(s.img,()=>{S.page=null})}
/* tunnels between stations */
for(let i=0;i<NS-1;i++){const a=SX(i)+HL,b=SX(i+1)-HL,len=b-a,mid=(a+b)/2;
 for(let x=a+.75;x<b;x+=1.5)L.ring.push([x,2,0]);
 L.walk.push([mid,FL-.12,2.38,0,0,0,len,1,1]);L.wedge.push([mid,FL+.006,1.95,0,0,0,len,1,1]);
 [[2.55,2.9,.034],[2.68,2.88,.028],[2.8,2.85,.04],[2.42,2.92,.026]].forEach(([y,z,r])=>L.cable.push([mid,y,z,0,0,Math.PI/2,r,len,r]));
 L.handrail.push([mid,2.05,2.8,0,0,Math.PI/2,.022,len,.022]);
 for(let x=a+.6;x<b;x+=1.5)L.bracket.push([x,2.64,2.95]);
 for(let x=a+6;x<b-3;x+=TLS)L.tlamp.push([x,3.32,2.66]);
 const sx=b-36;L.sigBox.push([sx,2.5,2.55]);L.sigG.push([sx,2.74,2.43]);
 for(let x=a+30;x<b-10;x+=60)L.tExit.push([x,2.95,2.8])}
inst(new THREE.BoxGeometry(2.4,.05,.16),M.lum,L.lum);
inst(new THREE.CylinderGeometry(.09,.09,.02,16),M.down,L.down);
inst(new THREE.PlaneGeometry(1,1),M.psdGlass,L.glass);
inst(new THREE.BoxGeometry(.06,PH+.02,.1),M.steel,L.post);
inst(new THREE.BoxGeometry(.05,PH-.1,.06),M.steel,L.leafPost);
inst(new THREE.BoxGeometry(1,.07,.15),M.steel,L.rail);
inst(new THREE.BoxGeometry(1,.1,.17),M.steel,L.sill);
inst(new THREE.BoxGeometry(4.58,1.46,.14),M.frame,L.frameRep);
inst(new THREE.BoxGeometry(4.58,1.46,.14),M.frame,L.xFrame);
inst(new THREE.BoxGeometry(1.7,.34,.14),M.frame,L.pidBox);
inst(new THREE.CylinderGeometry(.012,.012,.36,6),M.steel,L.rod);
inst(new THREE.BoxGeometry(1.1,.32,.12),M.frame,L.exitBox);
inst(G.exitF,exitMat,L.exit);
inst(new THREE.CylinderGeometry(.3,.3,4.3,28),M.col,L.col);
inst(new THREE.CylinderGeometry(.35,.35,.12,28),M.frame,L.colBase);
inst(new RoundedBoxGeometry(1.9,.05,.45,2,.02),M.steel,L.benchS);
inst(new THREE.BoxGeometry(.06,.46,.4),M.frame,L.benchL);
inst(new THREE.CylinderGeometry(.2,.2,.74,20),M.steel,L.bin);
inst(new THREE.BoxGeometry(.9,1.1,.16),M.red,L.cab);
inst(new THREE.SphereGeometry(.1,16,8,0,Math.PI*2,0,Math.PI/2),M.dome,L.dome.map(p=>[p[0],p[1],p[2],Math.PI,0,0]));
const ringGeo=uvs(new THREE.CylinderGeometry(3.05,3.05,1.5,44,1,true),6,1);ringGeo.rotateZ(Math.PI/2);
inst(ringGeo,M.concrete,L.ring);
inst(new THREE.BoxGeometry(1,.24,.95),M.walkway,L.walk);
inst(new THREE.BoxGeometry(1,.01,.06),M.yellow,L.wedge);
inst(new THREE.CylinderGeometry(1,1,1,8),M.cable,L.cable);
inst(new THREE.CylinderGeometry(1,1,1,8),M.steel,L.handrail);
inst(new THREE.BoxGeometry(.05,.55,.12),M.bracket,L.bracket);
inst(new THREE.BoxGeometry(.44,.13,.16),M.tlamp,L.tlamp);
inst(new THREE.BoxGeometry(.26,.75,.2),M.frame,L.sigBox);
inst(new THREE.SphereGeometry(.055,12,8),M.green,L.sigG);
inst(new THREE.BoxGeometry(.42,.16,.06),M.green,L.tExit);

/* our car's platform screen doors (animated) */
const psd=new THREE.Group();world.add(psd);const psdLeaves=[];
OURD.forEach(d=>{for(const sg of[-1,1]){const lg=new THREE.Group();const gl=new THREE.Mesh(new THREE.PlaneGeometry(1.0,PH-.16),M.psdGlass);gl.position.set(sg*.5,0,0);
 const ed=new THREE.Mesh(new THREE.BoxGeometry(.05,PH-.1,.06),M.steel);ed.position.set(sg*.03,0,0);const top=new THREE.Mesh(new THREE.BoxGeometry(1.0,.05,.06),M.steel);top.position.set(sg*.5,(PH-.16)/2,0);
 lg.add(gl,ed,top);lg.position.set(d+sg*.04,FL+.12+PH/2,ZP);lg.userData={d,sg};psd.add(lg);psdLeaves.push(lg)}});

/* polished floor reflections (desktop) */
let refl=null;
if(!mob){const RS={name:'FloorRefl',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},opacity:{value:.2}},
 vertexShader:`uniform mat4 textureMatrix;varying vec4 vUv;varying vec3 vW;void main(){vUv=textureMatrix*vec4(position,1.);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`uniform vec3 color;uniform sampler2D tDiffuse;uniform float opacity;varying vec4 vUv;varying vec3 vW;void main(){vec3 V=normalize(cameraPosition-vW);float f=pow(1.-clamp(V.y,0.,1.),3.);vec4 b=texture2DProj(tDiffuse,vUv);gl_FragColor=vec4(b.rgb*color,opacity*(.3+.7*f));}`};
 refl=new Reflector(new THREE.PlaneGeometry(40,PD-.2),{shader:RS,textureWidth:Math.round(innerWidth*DPR*.5),textureHeight:Math.round(innerHeight*DPR*.5),multisample:0,clipBias:.002,color:0xffffff});
 refl.material.transparent=true;refl.material.depthWrite=false;refl.rotation.x=-Math.PI/2;refl.position.set(0,FL+.004,(1.6+BW)/2);refl.renderOrder=1;world.add(refl)}

/* ---------- the car ---------- */
const cg=new THREE.Group();car.add(cg);
const CL=9.8,W2=1.35,TOP=FL+1.95,CEIL=FL+2.23,WY1=FL+.9,WY2=FL+1.84;
const SEGS=[[-CL,-7.2],[-5.8,-.7],[.7,5.8],[7.2,CL]];
function winsFor(a,b){const len=b-a;if(len>4){const m=.3,p=.46,w=(len-2*m-p)/2;return[[a+m,a+m+w],[b-m-w,b-m]]}const m=.32;return[[a+m,b-m]]}
{const fl=new THREE.Mesh(uvs(new THREE.PlaneGeometry(2*CL,2*W2),2*CL,2*W2),M.carFloor);fl.rotation.x=-Math.PI/2;fl.position.y=FL;cg.add(fl)}
const winList=[],skinGeos=[],stripeGeos=[];
for(const [a,b] of SEGS){const sh=new THREE.Shape();sh.moveTo(a,FL);sh.lineTo(b,FL);sh.lineTo(b,TOP);sh.lineTo(a,TOP);sh.lineTo(a,FL);
 const ws=winsFor(a,b);ws.forEach(([x1,x2])=>{sh.holes.push(drawRR(new THREE.Path(),x1,WY1,x2,WY2,.1));winList.push([x1,x2])});
 const geo=new THREE.ExtrudeGeometry(sh,{depth:.06,bevelEnabled:false,curveSegments:5});
 for(const side of[1,-1]){const m=new THREE.Mesh(geo,M.lam);if(side<0)m.rotation.y=Math.PI;m.position.z=side*W2;cg.add(m)}
 /* exterior skin and line stripe on the platform side */
 const sk=new THREE.ShapeGeometry(sh,5);sk.translate(0,0,W2+.064);skinGeos.push(sk);
 const sp=new THREE.PlaneGeometry(b-a,.09);sp.translate((a+b)/2,FL+.74,W2+.068);stripeGeos.push(sp)}
cg.add(new THREE.Mesh(mergeGeometries(skinGeos),M.body),new THREE.Mesh(mergeGeometries(stripeGeos),M.stripe));
for(const [x1,x2] of winList)for(const side of[1,-1]){const gl=new THREE.Mesh(new THREE.PlaneGeometry(x2-x1,WY2-WY1),M.glass);gl.position.set((x1+x2)/2,(WY1+WY2)/2,side*(W2+.03));cg.add(gl);
 const ring=new THREE.Shape();drawRR(ring,x1-.035,WY1-.035,x2+.035,WY2+.035,.12);ring.holes.push(drawRR(new THREE.Path(),x1,WY1,x2,WY2,.1));
 const gk=new THREE.Mesh(new THREE.ShapeGeometry(ring,5),M.rubber);gk.material.side=THREE.DoubleSide;gk.position.z=side*(W2-.003);cg.add(gk)}
/* ceiling with coves, light strips and vent */
const covePos=[];{const prof=[];for(let k=0;k<=8;k++){const th=k/8*Math.PI/2;prof.push([.86+(W2-.86)*Math.cos(th),TOP+(CEIL-TOP)*Math.sin(th)])}for(let k=8;k>=0;k--){const th=k/8*Math.PI/2;prof.push([-(.86+(W2-.86)*Math.cos(th)),TOP+(CEIL-TOP)*Math.sin(th)])}
 prof.forEach(p=>covePos.push(p));}
function coveGeo(len){const pos=[],idx=[];covePos.forEach(([z,y])=>pos.push(-len,y,z,len,y,z));for(let i=0;i<covePos.length-1;i++){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g}
{cg.add(new THREE.Mesh(coveGeo(CL),M.ceilCar));
 const roof=new THREE.Mesh(coveGeo(CL),M.roof);roof.scale.set(1,1,1.045);roof.position.y=.06;cg.add(roof);
 for(const z of[-.6,.6]){const ls=new THREE.Mesh(new THREE.BoxGeometry(2*CL-.6,.014,.14),M.carLight);ls.position.set(0,CEIL-.006,z);cg.add(ls)}
 const vent=new THREE.Mesh(new THREE.BoxGeometry(2*CL-1,.006,.09),M.carDark);vent.position.set(0,CEIL-.004,0);cg.add(vent)}
/* seats: fabric benches or individual plastic bucket seats */
const RUNS=[[-9.55,-7.3],[-5.75,-1.1],[1.1,5.75],[7.3,9.55]];
const seatC=[],seatB=[];
for(const side of[1,-1])for(const [a,b] of RUNS){const len=b-a,cx=(a+b)/2;
 if(TC.seatStyle==='bucket'){const n=Math.max(1,Math.floor(len/.5)),sw=len/n;for(let q=0;q<n;q++){const x=a+sw*(q+.5);seatC.push([x,FL+.45,side*(W2-.27),0,0,0,sw-.05,1,1]);seatB.push([x,FL+.78,side*(W2-.08),side*.1,0,0,sw-.05,1,1])}}
 else{const cu=new THREE.Mesh(uvs(new RoundedBoxGeometry(len,.11,.46,2,.035),len/.5,1),M.seat);cu.position.set(cx,FL+.44,side*(W2-.27));cg.add(cu);
  const bk=new THREE.Mesh(uvs(new RoundedBoxGeometry(len,.5,.09,2,.035),len/.5,1),M.seat);bk.position.set(cx,FL+.77,side*(W2-.08));bk.rotation.x=side*.1;cg.add(bk);
  for(let x=a+1.15;x<b-.3;x+=1.15){const dv=new THREE.Mesh(new RoundedBoxGeometry(.04,.32,.42,2,.015),M.pole);dv.position.set(x,FL+.62,side*(W2-.26));cg.add(dv)}}
 const ba=new THREE.Mesh(new THREE.BoxGeometry(len,.34,.3),M.carDark);ba.position.set(cx,FL+.2,side*(W2-.2));cg.add(ba);
 if(M.led){const lstrip=new THREE.Mesh(new THREE.BoxGeometry(len-.1,.012,.012),M.led);lstrip.position.set(cx,FL+.03,side*(W2-.36));cg.add(lstrip)}}
if(seatC.length){inst(new RoundedBoxGeometry(1,.1,.44,3,.04),M.seat,seatC,car);inst(new RoundedBoxGeometry(1,.5,.07,3,.03),M.seat,seatB,car)}
/* poles, grab rails and straps */
const poleL=[],railL=[],strapL=[],ringL=[];
for(const xd of[-6.5,0,6.5])for(const sx of[-.95,.95])for(const side of[1,-1])poleL.push([xd+sx,(FL+CEIL)/2,side*.98]);
for(const side of[1,-1])for(const [a,b] of RUNS){railL.push([(a+b)/2,FL+1.84,side*.98,0,0,Math.PI/2,1,b-a,1]);for(let x=a+.25;x<b-.1;x+=.42){strapL.push([x,FL+1.7,side*.98]);ringL.push([x,FL+1.55,side*.98,0,Math.PI/2,0])}}
inst(new THREE.CylinderGeometry(.019,.019,CEIL-FL,14),M.pole,poleL,car);
inst(new THREE.CylinderGeometry(.017,.017,1,12),M.pole,railL,car);
inst(new THREE.BoxGeometry(.022,.26,.006),M.carDark,strapL,car);
inst(new THREE.TorusGeometry(.05,.009,8,20),M.rubber,ringL,car);
/* doors: the +z side opens at the platform */
const leafShape=new THREE.Shape();leafShape.moveTo(0,0);leafShape.lineTo(.7,0);leafShape.lineTo(.7,1.95);leafShape.lineTo(0,1.95);leafShape.lineTo(0,0);leafShape.holes.push(drawRR(new THREE.Path(),.14,1.0,.56,1.72,.06));
const leafGeo=new THREE.ExtrudeGeometry(leafShape,{depth:.035,bevelEnabled:false,curveSegments:4});
const doorLeaves=[];
function leaf(x,z,edgeAt,parent=cg){const lg=new THREE.Group();lg.add(new THREE.Mesh(leafGeo,M.leaf));const gl=new THREE.Mesh(new THREE.PlaneGeometry(.42,.72),M.glass);gl.position.set(.35,1.36,.018);lg.add(gl);
 const ed=new THREE.Mesh(new THREE.BoxGeometry(.028,1.95,.05),M.rubber);ed.position.set(edgeAt,.975,.018);lg.add(ed);lg.position.set(x,FL,z);parent.add(lg);return lg}
for(const xd of[-6.5,0,6.5]){doorLeaves.push({g:leaf(xd-.7,W2+.012,.7),x:xd-.7,dir:-1});doorLeaves.push({g:leaf(xd,W2+.012,0),x:xd,dir:1});
 leaf(xd-.7,-(W2+.047),.7);leaf(xd,-(W2+.047),0);
 for(const side of[1,-1]){const th=new THREE.Mesh(new THREE.BoxGeometry(1.4,.012,.26),M.alu);th.position.set(xd,FL+.006,side*(W2-.13));cg.add(th);
  const ys=new THREE.Mesh(new THREE.BoxGeometry(1.4,.006,.05),M.yellow);ys.position.set(xd,FL+.004,side*(W2-.29));cg.add(ys)}
 const led=new THREE.Mesh(new THREE.BoxGeometry(.1,.016,.012),M.doorLED);led.position.set(xd,TOP+.03,W2-.012);cg.add(led);
 for(const sx of[-.86,.86]){const b=new THREE.Mesh(new RoundedBoxGeometry(.075,.13,.02,2,.008),M.carDark);b.position.set(xd+sx,FL+1.15,W2-.012);cg.add(b);
  const rg=new THREE.Mesh(new THREE.TorusGeometry(.022,.005,8,20),M.btnRing);rg.position.set(xd+sx,FL+1.15,W2-.024);cg.add(rg)}}
/* displays above the doors and cards along the cove */
const lcdC=cv(1280,384);drawLCD(lcdC,'this',0);const lcdT=T(lcdC,{wrap:false});const lcdMat=std({map:lcdT,emissive:0xffffff,emissiveMap:lcdT,emissiveIntensity:1.05,roughness:.3});
const coveZ=W2-.15,coveY=TOP+.12;
function onCove(x,housing,face){const gr=new THREE.Group();gr.position.set(x,coveY,coveZ);gr.lookAt(x,coveY-.55,coveZ-.84);housing.position.z=-.03;face.position.z=.002;gr.add(housing,face);cg.add(gr);return gr}
for(const xd of[-6.5,0,6.5])onCove(xd,new THREE.Mesh(new THREE.BoxGeometry(.7,.235,.05),M.carDark),new THREE.Mesh(new THREE.PlaneGeometry(.64,.192),lcdMat));
[-3.25,3.25,-8.5,8.5].forEach((x,j)=>{const t=T(drawAd(j),{wrap:false});onCove(x,new THREE.Mesh(new THREE.BoxGeometry(1.1,.32,.04),M.alu),new THREE.Mesh(new THREE.PlaneGeometry(1.04,.284),std({map:t,roughness:.5,emissive:0xffffff,emissiveMap:t,emissiveIntensity:.18})))});
/* end walls and gangways */
for(const e of[-1,1]){const w=new THREE.Mesh(new THREE.PlaneGeometry(2*W2,CEIL-FL),M.lam);w.material=M.lam.clone();w.material.side=THREE.DoubleSide;w.position.set(e*CL,(FL+CEIL)/2,0);w.rotation.y=-e*Math.PI/2;cg.add(w);
 const dw=new THREE.Mesh(new THREE.PlaneGeometry(.5,.9),phys({color:0x0b0e12,roughness:.05,metalness:.4,clearcoat:1}));dw.position.set(e*(CL-.01),FL+1.4,0);dw.rotation.y=-e*Math.PI/2;cg.add(dw);
 const gw=new THREE.Mesh(new THREE.BoxGeometry(.8,2.05,2.3),M.gangway);gw.position.set(e*(CL+.4),FL+1.02,0);cg.add(gw)}
/* neighbouring cars: exterior shells so the platform view reads as a whole train */
function shell(ox){const g=new THREE.Group();const sh=new THREE.Shape();sh.moveTo(-CL,FL);sh.lineTo(CL,FL);sh.lineTo(CL,TOP);sh.lineTo(-CL,TOP);sh.lineTo(-CL,FL);
 const panes=[],seams=[];winList.forEach(([x1,x2])=>{sh.holes.push(drawRR(new THREE.Path(),x1,WY1,x2,WY2,.1));const p=new THREE.PlaneGeometry(x2-x1,WY2-WY1);p.translate((x1+x2)/2,(WY1+WY2)/2,W2+.04);panes.push(p)});
 OURD.forEach(xd=>{for(const off of[-.7,0]){const x1=xd+off+.14,x2=xd+off+.56;sh.holes.push(drawRR(new THREE.Path(),x1,FL+1.0,x2,FL+1.72,.06));const p=new THREE.PlaneGeometry(x2-x1,.72);p.translate((x1+x2)/2,FL+1.36,W2+.04);panes.push(p)}
  for(const sx of[-.7,0,.7]){const q=new THREE.BoxGeometry(.018,1.95,.01);q.translate(xd+sx,FL+.975,W2+.07);seams.push(q)}});
 const sk=new THREE.ShapeGeometry(sh,5);sk.translate(0,0,W2+.064);
 const st=new THREE.PlaneGeometry(2*CL,.09);st.translate(0,FL+.74,W2+.068);
 g.add(new THREE.Mesh(sk,M.body),new THREE.Mesh(st,M.stripe),new THREE.Mesh(mergeGeometries(panes),M.shellGlass),new THREE.Mesh(mergeGeometries(seams),M.rubber));
 const roof=new THREE.Mesh(coveGeo(CL),M.roof);roof.scale.set(1,1,1.045);roof.position.y=.06;g.add(roof);
 const gw=new THREE.Mesh(new THREE.BoxGeometry(.8,2.05,2.3),M.gangway);gw.position.set(Math.sign(ox)*(CL+.4),FL+1.02,0);g.add(gw);
 g.position.x=ox;cg.add(g);return g}
shell(2*CL+.8);shell(-(2*CL+.8));
/* interior lighting */
const iLights=[-6.5,0,6.5].map(x=>{const l=new THREE.PointLight(new THREE.Color(LT),1.7,9,2);l.position.set(x,CEIL-.12,0);cg.add(l);return l});
const hemiC=new THREE.HemisphereLight(0xffffff,0x434850,.14);car.add(hemiC);
const outL=new THREE.PointLight(0xfff1dc,0,14,2);outL.position.set(0,3.7,4.6);cg.add(outL);

/* ---------- environment maps ---------- */
const pmrem=new THREE.PMREMGenerator(renderer);
const emis=v=>new THREE.MeshBasicMaterial({color:new THREE.Color(1,.97,.92).multiplyScalar(v)});
function envStation(){const s=new THREE.Scene();s.add(new THREE.Mesh(new THREE.BoxGeometry(40,9,16),new THREE.MeshBasicMaterial({color:0x2c2b28,side:THREE.BackSide})));
 for(const z of[-2,3]){const m=new THREE.Mesh(new THREE.BoxGeometry(36,.08,.25),emis(9));m.position.set(0,4.2,z);s.add(m)}
 const w=new THREE.Mesh(new THREE.PlaneGeometry(40,8.6),new THREE.MeshBasicMaterial({color:new THREE.Color(TS.tile).multiplyScalar(.85)}));w.position.z=6.4;w.rotation.y=Math.PI;s.add(w);
 const sg=new THREE.Mesh(new THREE.PlaneGeometry(6,1.8),new THREE.MeshBasicMaterial({color:new THREE.Color(.7,.75,.9).multiplyScalar(2.2)}));sg.position.set(0,1.0,6.35);sg.rotation.y=Math.PI;s.add(sg);
 const f=new THREE.Mesh(new THREE.PlaneGeometry(40,16),new THREE.MeshBasicMaterial({color:new THREE.Color(TS.floor).multiplyScalar(.6)}));f.rotation.x=-Math.PI/2;f.position.y=-4.4;s.add(f);return s}
function envTunnel(){const s=new THREE.Scene();s.add(new THREE.Mesh(new THREE.BoxGeometry(40,7,7),new THREE.MeshBasicMaterial({color:0x0b0a09,side:THREE.BackSide})));
 for(let x=-18;x<=18;x+=12){const l=new THREE.Mesh(new THREE.BoxGeometry(.5,.15,.15),emis(7));l.position.set(x,1.3,3.3);s.add(l)}return s}
function envCar(){const s=new THREE.Scene();s.add(new THREE.Mesh(new THREE.BoxGeometry(20,3,3),new THREE.MeshBasicMaterial({color:new THREE.Color(TC.wall).multiplyScalar(.35),side:THREE.BackSide})));
 for(const z of[-.6,.6]){const m=new THREE.Mesh(new THREE.BoxGeometry(18,.03,.16),new THREE.MeshBasicMaterial({color:new THREE.Color(LT).multiplyScalar(10)}));m.position.set(0,1.45,z);s.add(m)}
 for(let x=-8;x<=8;x+=2.6)for(const z of[-1.45,1.45]){const w=new THREE.Mesh(new THREE.PlaneGeometry(2,.9),new THREE.MeshBasicMaterial({color:0x8a8f96}));w.position.set(x,.2,z);w.rotation.y=z>0?Math.PI:0;s.add(w)}return s}
const ENV={st:pmrem.fromScene(envStation(),.02).texture,tu:pmrem.fromScene(envTunnel(),.03).texture,car:pmrem.fromScene(envCar(),.02).texture};
world.environment=ENV.st;car.environment=ENV.car;car.environmentIntensity=.42;
M.body.envMap=ENV.st;M.body.envMapIntensity=.6;M.roof.envMap=ENV.st;M.roof.envMapIntensity=.4;M.stripe.envMap=ENV.st;M.stripe.envMapIntensity=.4;

/* ---------- world light rig (follows the camera) ---------- */
const NL=mob?4:8,stL=[],tuL=[],spL=[];const ROWS=NL>4?[3.6,6.0]:[4.8];
for(let k=0;k<NL;k++){const l=new THREE.PointLight(0xfff2e2,0,24,2);world.add(l);stL.push(l)}
for(let k=0;k<(mob?2:4);k++){const l=new THREE.PointLight(0xffd29a,0,10,2);world.add(l);tuL.push(l)}
for(let k=0;k<(mob?1:2);k++){const l=new THREE.PointLight(0xeef3ff,0,6,2);world.add(l);spL.push(l)}
const hemiW=new THREE.HemisphereLight(0xfff0de,0x34332f,.12);world.add(hemiW);
const sfAt=x=>{const i=clamp(Math.round(x/D),0,NS-1);return 1-ss(HL-5,HL+6,Math.abs(x-SX(i)))};

/* ---------- post-processing ---------- */
const RTO={type:THREE.HalfFloatType,samples:mob?0:4};
const rtWorld=new THREE.WebGLRenderTarget(4,4,RTO);
const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(4,4,RTO));
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
class RidePass extends Pass{constructor(){super();this.needsSwap=false;this.amount=0;
  this.blur=new THREE.ShaderMaterial({uniforms:{tDiffuse:{value:null},dir:{value:new THREE.Vector2()}},vertexShader:VS,depthTest:false,depthWrite:false,
   fragmentShader:'uniform sampler2D tDiffuse;uniform vec2 dir;varying vec2 vUv;void main(){vec3 a=vec3(0.);float t=0.;for(int i=0;i<15;i++){float f=float(i)/14.-.5;float w=1.-abs(f)*1.3;a+=texture2D(tDiffuse,vUv+dir*f).rgb*w;t+=w;}gl_FragColor=vec4(a/t,1.);}'});
  this.copy=new THREE.ShaderMaterial({uniforms:{tDiffuse:{value:null}},vertexShader:VS,depthTest:false,depthWrite:false,fragmentShader:'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){gl_FragColor=vec4(texture2D(tDiffuse,vUv).rgb,1.);}'});
  this.quad=new FullScreenQuad(this.copy)}
 render(r,wb,rb){r.setRenderTarget(rtWorld);r.setClearColor(0x000000,1);r.clear();r.render(world,camera);
  const moving=this.amount>.0004;
  if(!moving)r.render(car,camera);/* standing still: car and world share one depth buffer */
  r.setRenderTarget(this.renderToScreen?null:rb);r.clear();const m=moving?this.blur:this.copy;m.uniforms.tDiffuse.value=rtWorld.texture;if(moving)m.uniforms.dir.value.set(this.amount,0);this.quad.material=m;this.quad.render(r);
  if(moving){r.clearDepth();r.render(car,camera)}}}
const ride=new RidePass();composer.addPass(ride);
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),mob?.14:.16,.22,1.15);composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},time:{value:0},vig:{value:.34},grain:{value:mob?.022:.03},ca:{value:mob?0:.0016},res:{value:new THREE.Vector2(1,1)}},vertexShader:VS,
 fragmentShader:'uniform sampler2D tDiffuse;uniform float time,vig,grain,ca;uniform vec2 res;varying vec2 vUv;float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec2 c=vUv-.5;float r2=dot(c,c);vec2 o=c*ca*(1.+r2*6.);vec3 col=vec3(texture2D(tDiffuse,vUv-o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+o).b);col*=1.-vig*smoothstep(.05,.5,r2);float n=hs(floor(vUv*res)+fract(time*7.)*97.);col+=(n-.5)*grain;gl_FragColor=vec4(col,1.);}'});
composer.addPass(grade);
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h);composer.setPixelRatio(DPR);composer.setSize(w,h);rtWorld.setSize(Math.round(w*DPR),Math.round(h*DPR));camera.aspect=w/h;camera.updateProjectionMatrix();grade.uniforms.res.value.set(w*DPR,h*DPR);if(refl)refl.getRenderTarget().setSize(Math.round(w*DPR*.5),Math.round(h*DPR*.5))}
resize();addEventListener('resize',resize);

/* ---------- camera choreography ---------- */
const getR=()=>{const P=window.__rideP||0;return window.__ride?window.__ride(P):{s:0,phase:'entry',u:0,L:3,d:0,t:0,from:0}};
/* poses relative to the car. t: standing in the car while riding; d: at the open door reading the sign; s: leaning out to read the screen.
   f = [desktop, portrait] field of view. Entry: on the platform facing the wall, turn, walk in, turn to the riding pose. */
const POSE={t:{e:new V3(-1.25,FL+EYE,-.55),l:new V3(2.2,FL+1.36,2.4),f:[64,82]},
 d:{e:new V3(0,FL+EYE,.72),ep:new V3(0,FL+EYE,1.12),l:new V3(0,SGY-.1,BW),f:[44,76]},
 s:{e:new V3(0,FL+EYE-.05,1.12),ep:new V3(0,FL+EYE-.05,1.22),l:new V3(0,SCY,BW),f:[33,60]}};
const ang=(e,l)=>{const dx=l.x-e.x,dy=l.y-e.y,dz=l.z-e.z;return[Math.atan2(dx,dz),Math.atan2(dy,Math.hypot(dx,dz))]};
const [YT,PT]=ang(POSE.t.e,POSE.t.l);
/* dwell timeline, in viewport heights from the moment the train stops */
const DW={walk:[.05,.38],tilt:[.8,1.05],pages:1.05,per:.5};window.__DW=DW;
const EN={turn:[.9,1.55],walk:[1.55,2.3],back:[2.3,2.92]};window.__EN=EN;
const cam={e:new V3(),yaw:0,pitch:0,fov:55},tgt={e:new V3(),yaw:0,pitch:0,fov:55};
function poseAt(R,port,out){const fi=port?1:0,pe=o=>port&&o.ep?o.ep:o.e;
 if(R.phase==='entry'){const u=R.u,k1=ss(EN.turn[0],EN.turn[1],u),k2=ss(EN.walk[0],EN.walk[1],u),k3=ss(EN.back[0],EN.back[1],u);
  const z0=port?3.05:3.25,z1=port?2.9:3.1,ly=port?2.95:3.08,p0=Math.atan2(ly-(FL+EYE),BW-z0);
  out.e.set(lerp(0,POSE.t.e.x,k3),FL+EYE,lerp(lerp(lerp(z0,z1,k1),.05,k2),POSE.t.e.z,k3));
  out.yaw=lerp(lerp(0,Math.PI,k1),YT,k3);out.pitch=lerp(lerp(lerp(p0,-.1,k1),-.05,k2),PT,k3);
  out.fov=lerp(lerp(port?82:50,port?84:62,k1),POSE.t.f[fi],k3);return out}
 let wD=0,wS=0;if(R.phase==='dwell'){wD=ss(DW.walk[0],DW.walk[1],R.u);wS=ss(DW.tilt[0],DW.tilt[1],R.u)}else if(R.from>0){const k=1-ss(0,.14,R.t);wD=k;wS=k}
 out.e.copy(pe(POSE.t)).lerp(pe(POSE.d),wD).lerp(pe(POSE.s),wS);
 const [yd,pd]=ang(pe(POSE.d),POSE.d.l),[ys,ps]=ang(pe(POSE.s),POSE.s.l);
 out.yaw=lerp(lerp(YT,yd,wD),ys,wS);out.pitch=lerp(lerp(PT,pd,wD),ps,wS);out.fov=lerp(lerp(POSE.t.f[fi],POSE.d.f[fi],wD),POSE.s.f[fi],wS);return out}

/* ---------- frame ---------- */
let first=true,time=0,prevX=0,vel=0,acc=0,walk=0,doorPrev=1,lastLCD='',said='',axles=null,lastHud='';const prevE=new V3();
const AX=[-8.1,-5.9,5.9,8.1];
const ptr={x:0,y:0,sx:0,sy:0};if(matchMedia('(pointer:fine)').matches&&!reduce)addEventListener('pointermove',e=>{ptr.x=e.clientX/innerWidth*2-1;ptr.y=e.clientY/innerHeight*2-1},{passive:true});
function hud(t){if(t!==lastHud){lastHud=t;window.__hud&&window.__hud(t)}}
const tgtV=new V3();
function pageFor(R){const s=ST[R.s],S=stations[R.s];if(R.phase!=='dwell'||s.hero)return 'arr';if(R.u<DW.pages)return 'arr';const rest=S.pages.length-1;if(rest<=0)return 'arr';return S.pages[1+Math.min(rest-1,Math.floor((R.u-DW.pages)/DW.per))]}
window.__pages=i=>stations[i]?stations[i].pages.length:1;

function frame(dt){
 time+=dt;const R=getR();
 let x;if(R.phase==='travel'){const u=clamp((R.t-.1)/.9,0,1);x=SX(R.from)+trap(u)*D}else x=SX(R.s);
 const vRaw=clamp((x-prevX)/Math.max(dt,1e-4),-45,45);prevX=x;const a=(vRaw-vel)/Math.max(dt,1e-3);vel=damp(vel,vRaw,7,dt);acc=damp(acc,clamp(a,-5,5),3,dt);
 const vn=clamp(Math.abs(vel)/20,0,1);cg.position.x=x;
 /* doors (car and platform screen doors) */
 const door=R.phase==='entry'?1:R.phase==='dwell'?ss(0,.12,R.u):1-ss(0,.09,R.t);
 doorLeaves.forEach(o=>o.g.position.x=o.x+o.dir*.68*door);
 const si=clamp(Math.round(x/D),0,NS-1),atSt=Math.abs(x-SX(si))<.5;psd.position.x=SX(si);psdLeaves.forEach(lg=>{const {d,sg}=lg.userData;lg.position.x=d+sg*(.04+(atSt?door:0)*.98)});
 if(refl)refl.position.x=SX(si);
 M.doorLED.emissiveIntensity=R.phase==='travel'&&R.t<.1?(Math.sin(time*20)>0?2.5:0):0;
 /* camera */
 const port=innerWidth<innerHeight;poseAt(R,port,tgt);
 if(first||TEST||reduce){cam.e.copy(tgt.e);cam.yaw=tgt.yaw;cam.pitch=tgt.pitch;cam.fov=tgt.fov}
 else{const l=4;cam.e.x=damp(cam.e.x,tgt.e.x,l,dt);cam.e.y=damp(cam.e.y,tgt.e.y,l,dt);cam.e.z=damp(cam.e.z,tgt.e.z,l,dt);cam.yaw=damp(cam.yaw,tgt.yaw,l*1.2,dt);cam.pitch=damp(cam.pitch,tgt.pitch,l*1.2,dt);cam.fov=damp(cam.fov,tgt.fov,4,dt)}
 const wv=cam.e.distanceTo(prevE)/Math.max(dt,1e-3);prevE.copy(cam.e);walk+=wv*dt*11;
 const bob=reduce?0:Math.sin(walk)*.012*Math.min(1,wv/.6);
 const sway=reduce?0:(Math.sin(time*1.7)*.016+Math.sin(time*4.1)*.005)*vn;
 ptr.sx=damp(ptr.sx,ptr.x,2.5,dt);ptr.sy=damp(ptr.sy,ptr.y,2.5,dt);const br=reduce||TEST?0:1,still=1-vn;
 camera.position.set(x+cam.e.x-acc*.012+br*Math.sin(time*.7)*.004*still,cam.e.y+bob+br*Math.sin(time*1.1)*.006*still+(reduce?0:(Math.sin(time*11)*.0035+(Math.random()-.5)*.003)*vn),cam.e.z+sway);
 const yaw=cam.yaw-ptr.sx*.05,pit=cam.pitch-ptr.sy*.03;
 tgtV.set(camera.position.x+Math.sin(yaw)*Math.cos(pit),camera.position.y+Math.sin(pit),camera.position.z+Math.cos(yaw)*Math.cos(pit)+sway*.1);
 camera.lookAt(tgtV);if(!reduce)camera.rotateZ(Math.sin(time*1.3)*.005*vn-acc*.0012);
 if(Math.abs(camera.fov-cam.fov)>.01){camera.fov=cam.fov;camera.updateProjectionMatrix()}
 ride.amount=reduce?0:clamp(Math.abs(vel)*.0011,0,.03);
 /* lighting follows the camera */
 const cx=camera.position.x,sf=sfAt(cx);
 world.environment=sf>.5?ENV.st:ENV.tu;world.environmentIntensity=lerp(.12,.3,sf);hemiW.intensity=lerp(.03,.15,sf);
 const base=Math.round(cx/5)*5,per=NL/ROWS.length;
 stL.forEach((l,k)=>{const row=Math.floor(k/per),o=(k%per)-(per-1)/2,lx=base+o*5,dx=lx-cx,w=Math.abs(dx)<10?Math.cos(Math.PI*dx/20)**2:0;l.position.set(lx,5.05,ROWS[row]);l.intensity=(NL>4?8:13)*w*sfAt(lx)});
 const ti=clamp(Math.floor(cx/D),0,Math.max(0,NS-2)),ta=SX(ti)+HL+6;{const kk=Math.round((cx-ta)/TLS);tuL.forEach((l,k)=>{const lx=ta+(kk+k-Math.floor(tuL.length/2))*TLS,inT=lx>SX(ti)+HL&&lx<SX(ti+1)-HL,w=Math.exp(-(((lx-cx)/14)**2));l.position.set(lx,3.15,2.45);l.intensity=inT?3*w:0})}
 spL.forEach((l,k)=>{l.position.set(x+(k-(spL.length-1)/2)*4.5,2.6,1.85);l.intensity=2.2});
 let pulse=0;{const kk=Math.round((x-ta)/TLS);for(let k=-1;k<=1;k++){const lx=ta+(kk+k)*TLS;if(lx>SX(ti)+HL&&lx<SX(ti+1)-HL)pulse+=Math.exp(-(((lx-x)/3.5)**2))}}
 const outside=cam.e.z>W2+.1;
 outL.intensity=(outside?9:5)*sf+pulse*2.5*(1-sf);M.glass.opacity=lerp(.42,.16,sf);
 /* displays */
 const lm=R.phase!=='travel'?'this':R.t<.1?'closing':R.t>.78?'arr':'next',li=R.s;if(lm+li!==lastLCD){lastLCD=lm+li;drawLCD(lcdC,lm,li);lcdT.needsUpdate=true}
 const S=stations[R.s],pg=pageFor(R);
 if(S&&S.page!==pg){S.page=pg;drawScreen(S.scC,ST[R.s],R.s,pg);S.scT.needsUpdate=true}
 if(R.phase==='travel'&&R.from!==R.s){const P=stations[R.from];if(P&&P.page!=='arr'){P.page='arr';drawScreen(P.scC,ST[R.from],R.from,'arr');P.scT.needsUpdate=true}}
 const s=ST[R.s];
 if(R.phase==='entry')hud(`${s.t}. ${s.intro} ${LBL.scrollToBoard||'Scroll to board'}.`);
 else if(R.phase==='travel')hud(`${LBL.nextStation||'Next station'}: ${s.t}.`);
 else hud(pg==='arr'?`${LBL.station||'Station'} ${R.s} / ${NS-1}: ${s.t}. ${s.post} ${s.yr}`:pg==='img'?`${s.t}: ${s.cap||LBL.photo||'Photo'}`:`${s.t}, ${pg+1} / ${s.r.length}: ${s.r[pg]}`);
 /* sound */
 const au=window.__audio;if(au){au.train(vel,acc);
  if(!axles)axles=AX.map(o=>Math.floor((x+o)/18));AX.forEach((o,k)=>{const j=Math.floor((x+o)/18);if(j!==axles[k]){axles[k]=j;if(vn>.04)au.clack(vn)}});
  if(door>.05&&doorPrev<=.05)au.doors(true);if(door<.95&&doorPrev>=.95){au.doors(false);au.depart&&au.depart()}
  if(R.phase==='travel'&&R.t>.16&&R.t<.7&&said!=='n'+R.s){said='n'+R.s;au.next&&au.next(R.s-1)}
  if(R.phase==='dwell'&&R.u<.6&&said!=='a'+R.s){said='a'+R.s;au.arrive&&au.arrive(R.s-1)}
  if(R.phase==='entry'&&said.startsWith('a')&&R.u<.5)said=''}
 doorPrev=door;
 grade.uniforms.time.value=time;
 if(TEST)renderer.info.reset();composer.render(dt);first=false;
}
/* warm up: compile shaders before the first visible frame */
renderer.compile(world,camera);renderer.compile(car,camera);
if(TEST){renderer.info.autoReset=false;window.__R=renderer;window.__B=bloom;window.__M=M}
let last=performance.now(),ready=false;
renderer.setAnimationLoop(()=>{const now=performance.now(),dt=Math.min(.05,(now-last)/1000);last=now;if(document.hidden)return;
 const fade=window.__fade||0;host.style.opacity=String(1-fade);if(fade>=.999&&ready)return;frame(dt);
 if(!ready){ready=true;window.__threeReady=true;DOC.classList.add('three')}});
