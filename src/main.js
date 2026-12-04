{
/* ---------- journey config ---------- */
const DOC=document.documentElement;
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let J={};try{J=JSON.parse($('#journey').textContent)}catch(e){console.error('Metro Effect: the journey JSON is not valid.',e)}
J.stations=(J.stations||[]).filter(Boolean).map(s=>Object.assign({},s,{details:Array.isArray(s.details)?s.details.filter(Boolean):(s.details?[s.details]:[])}));
J.line=Object.assign({name:'Line 1',color:'#e5412d'},J.line||{});
const LBL=Object.assign({thisStation:'This station',nextStation:'Next station',arriving:'Arriving',doorsOpen:'Doors open · mind the gap',doorsClosing:'Doors closing',doorsRight:'Doors open on the right',
 arrivedAt:'You have arrived at',welcome:'Welcome aboard',platform:'Platform 1',routeMap:'Route map',youAreHere:'You are here',keepScrolling:'Keep scrolling',scrollToBoard:'Scroll to board',
 stations:'stations',station:'Station',start:'Start',terminus:'Terminus · thank you for riding',details:'Details',photo:'Photo',exit:'Exit',wayOut:'Way out',nextTrain:'Next train',due:'Due',
 terminates:'This train terminates',mindTheGap:'Please mind the gap',holdOn:'Hold the handrail while the train is moving.',nowBoarding:'Now boarding',sound:'Sound',rideAgain:'Ride again',
 thisIs:'This is {name}.',nextIs:'The next station is {name}.',skip:'Skip to the end'},J.labels||{});
window.__J=J;window.__LBL=LBL;
const fmtL=(s,o)=>String(s||'').replace(/\{(\w+)\}/g,(_,k)=>o[k]??'');
DOC.style.setProperty('--line',J.line.color);
if(J.theme&&J.theme.font){const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family='+encodeURIComponent(J.theme.font)+':wght@400;500;600;700;800&display=swap';document.head.appendChild(l);DOC.style.setProperty('--fx',`"${J.theme.font}", Archivo, "Arial Narrow", Arial, sans-serif`)}
if(J.lang)DOC.lang=J.lang;

/* ---------- page text ---------- */
const N=J.stations.length;
$('#jTitle').textContent=J.title||'';$('#jIntro').textContent=J.intro||'';
$('#lineName').textContent=J.line.name;$('#hTitle').textContent=J.title||'';
$('#depart').lastChild.textContent=LBL.scrollToBoard;$('#sndL').textContent=LBL.sound;
$('#stops').innerHTML=J.stations.map((s,i)=>`<li style="--c:${esc(s.color||'var(--line)')}">${s.image?`<img src="${esc(s.image)}" alt="${esc(s.imageAlt||s.imageCaption||s.name||'')}" loading="lazy">`:''}<div><span class="mono">${esc(LBL.station)} ${String(i+1).padStart(2,'0')}${s.meta?' · '+esc(s.meta):''}</span><h3>${esc(s.name)}</h3>${s.subtitle?`<p class="sub">${esc(s.subtitle)}</p>`:''}${s.details.length?`<ul>${s.details.map(d=>`<li>${esc(d)}</li>`).join('')}</ul>`:''}</div></li>`).join('');
const E=J.end||{};
$('#endK').textContent=E.kicker||LBL.endKicker||'Terminus';$('#endT').textContent=E.title||J.title||'';$('#endP').textContent=E.text||'';
$('#endL').innerHTML=(E.links||[]).filter(l=>l&&l.url).map((l,i)=>`<a class="btn${i?'':' pri'}" href="${esc(l.url)}"${/^https?:/i.test(l.url)?' target="_blank" rel="noopener"':''}>${esc(l.label||l.url)}</a>`).join('')+`<a class="btn ghost" href="#top" id="again">${esc(LBL.rideAgain)} ↑</a>`;
const PL=[{meta:LBL.start,name:J.title}].concat(J.stations);
$('#lp').insertAdjacentHTML('beforeend',PL.map((s,i)=>`<button data-i="${i}" style="left:calc(8px + (100% - 16px) * ${i/Math.max(1,PL.length-1)})" aria-label="${esc((i?LBL.station+' '+i+': ':'')+(s.name||''))}"><span>${esc(String(s.meta||String(i).padStart(2,'0')).slice(0,12))}</span></button>`).join(''));
window.__hud=t=>{const h=$('#hud');if(h)h.textContent=t};

/* ---------- sound: rumble, motor, rail clacks, doors, voice-over ---------- */
const VC=Object.assign({enabled:true,lang:'',voice:'',rate:.95,pitch:1,volume:1,announce:true,intro:'',introAudio:'',outro:''},J.voice||{});
let ac=null,master=null,on=false,rum=null,rumLP=null,mot=null,mot2=null,motG=null,verb=null,nb=null;
function initAudio(){
 ac=new (window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.gain.value=0;master.connect(ac.destination);
 const irL=Math.floor(ac.sampleRate*1.8),ir=ac.createBuffer(2,irL,ac.sampleRate);for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<irL;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/irL,3)}
 verb=ac.createConvolver();verb.buffer=ir;const vg=ac.createGain();vg.gain.value=.32;verb.connect(vg).connect(master);
 const len=ac.sampleRate*3;nb=ac.createBuffer(1,len,ac.sampleRate);const d=nb.getChannelData(0);let last=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=last*3.5}
 const src=ac.createBufferSource();src.buffer=nb;src.loop=true;rumLP=ac.createBiquadFilter();rumLP.type='lowpass';rumLP.frequency.value=110;rum=ac.createGain();rum.gain.value=.02;src.connect(rumLP).connect(rum).connect(master);src.start();
 mot=ac.createOscillator();mot.type='sawtooth';mot2=ac.createOscillator();mot2.type='sawtooth';const bp=ac.createBiquadFilter();bp.type='bandpass';bp.Q.value=5;bp.frequency.value=900;motG=ac.createGain();motG.gain.value=0;mot.connect(bp);mot2.connect(bp);bp.connect(motG).connect(master);mot.start();mot2.start()}
function beep(f,t,dur){const o=ac.createOscillator(),g=ac.createGain();o.type='square';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.045,t+.01);g.gain.setValueAtTime(.045,t+dur-.02);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(master);g.connect(verb);o.start(t);o.stop(t+dur+.03)}
function chime(fs=[659,523]){if(!on||!ac)return;fs.forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.3;o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.13,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+1.1);o.connect(g);g.connect(master);g.connect(verb);o.start(t);o.stop(t+1.2)})}
function hiss(t,dur,vol){const s=ac.createBufferSource();s.buffer=nb;const f=ac.createBiquadFilter();f.type='highpass';f.frequency.value=2600;const g=ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.04);g.gain.exponentialRampToValueAtTime(.0001,t+dur);s.connect(f).connect(g).connect(master);s.start(t,Math.random(),dur+.05)}
/* voice-over: the browser voice reads the scripts; a station's MP3 (audio) plays instead when given */
const TTS='speechSynthesis' in window;let voices=[];const loadV=()=>{try{voices=TTS?speechSynthesis.getVoices():[]}catch(e){}};loadV();if(TTS&&speechSynthesis.addEventListener)speechSynthesis.addEventListener('voiceschanged',loadV);
function pickVoice(){if(!voices.length)loadV();const want=String(VC.voice||'').toLowerCase(),lang=String(VC.lang||J.lang||'').toLowerCase();let v=want&&voices.find(x=>x.name.toLowerCase().includes(want));
 if(!v&&lang)v=voices.find(x=>x.lang.toLowerCase()===lang)||voices.find(x=>x.lang.toLowerCase().startsWith(lang.slice(0,2)));if(!v&&!lang)v=voices.find(x=>/^en[-_]GB/i.test(x.lang))||voices.find(x=>/^en/i.test(x.lang));return v||null}
let clip=null,token=0;
function hush(){token++;try{TTS&&speechSynthesis.cancel()}catch(e){}if(clip){try{clip.pause()}catch(e){}clip=null}}
function say(parts,delay=700){if(!on||VC.enabled===false)return;hush();const my=token;parts=parts.filter(p=>p&&(p.text||p.audio));let i=0;
 const next=()=>{if(my!==token||!on||i>=parts.length)return;const p=parts[i++];
  if(p.audio){clip=new Audio(p.audio);clip.volume=+VC.volume||1;clip.onended=next;clip.onerror=next;clip.play().catch(next)}
  else if(p.text&&TTS){const u=new SpeechSynthesisUtterance(p.text);const v=pickVoice();if(v){u.voice=v;u.lang=v.lang}else if(VC.lang||J.lang)u.lang=VC.lang||J.lang;u.rate=+VC.rate||1;u.pitch=+VC.pitch||1;u.volume=+VC.volume||1;u.onend=next;u.onerror=next;speechSynthesis.speak(u)}
  else next()};
 setTimeout(next,delay)}
const stationParts=i=>{const s=J.stations[i];if(!s)return[];const p=[];if(VC.announce!==false)p.push({text:fmtL(LBL.thisIs,{name:s.name})});if(s.audio)p.push({audio:s.audio});else if(s.voice)p.push({text:s.voice});return p};
window.__audio={
 train(v,a){if(!on||!ac)return;const t=ac.currentTime,vn=Math.min(1,Math.abs(v)/22),an=Math.min(1,Math.abs(a)/1.2);rum.gain.setTargetAtTime(.02+vn*.3,t,.12);rumLP.frequency.setTargetAtTime(90+vn*420,t,.12);const f=140+vn*760;mot.frequency.setTargetAtTime(f,t,.1);mot2.frequency.setTargetAtTime(f*1.5,t,.1);motG.gain.setTargetAtTime(.004+an*.028*(.3+vn),t,.15)},
 clack(vn){if(!on||!ac)return;const t=ac.currentTime;[0,.1].forEach((dt,i)=>{const s=ac.createBufferSource();s.buffer=nb;const f=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=i?1500:1000;f.Q.value=2.5;const g=ac.createGain();g.gain.setValueAtTime(.0001,t+dt);g.gain.exponentialRampToValueAtTime(.22*vn+.01,t+dt+.005);g.gain.exponentialRampToValueAtTime(.0001,t+dt+.09);s.connect(f).connect(g).connect(master);s.start(t+dt,Math.random()*2,.12)})},
 doors(open){if(!on||!ac)return;const t=ac.currentTime;if(open){chime([659,523]);hiss(t+.05,.7,.1)}else{[0,.3,.6].forEach(d=>beep(880,t+d,.18));hiss(t+.95,.6,.1)}},
 arrive(i){say(stationParts(i),1100);if(i===N-1&&VC.outro){const p=stationParts(i);p.push({text:VC.outro});say(p,1100)}},
 next(i){if(VC.announce!==false&&J.stations[i])say([{text:fmtL(LBL.nextIs,{name:J.stations[i].name})}],200)},
 depart(){hush()},
 entry(){say([VC.introAudio?{audio:VC.introAudio}:{text:VC.intro||[J.title,J.intro].filter(Boolean).join('. ')}],500)}};
window.__chime=chime;
$('#snd').addEventListener('click',()=>{try{if(!ac)initAudio();on=!on;ac.resume();master.gain.setTargetAtTime(on?1:0,ac.currentTime,.3);$('#snd').classList.toggle('on',on);$('#snd').setAttribute('aria-pressed',on);
 if(on){chime([523,659]);const r=window.__ride&&window.__ride(window.__rideP||0);if(!r||r.phase==='entry')window.__audio.entry();else if(r.phase==='dwell')window.__audio.arrive(r.s-1)}else hush()}catch(e){}});

/* ---------- split-flap preloader ---------- */
const CH='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.-+ ';
const pre=$('#pre'),board=$('#board'),W=17;
const rows=[[LBL.nowBoarding,0],[J.title||'',1],[J.line.name,0]].map(r=>[String(r[0]).toUpperCase().normalize('NFKD').replace(/[^\x20-\x7E]/g,'').slice(0,W),r[1]]);
board.innerHTML=rows.map(r=>`<div class="row">${Array.from({length:W},()=>`<span class="flap${r[1]?' r':''}"> </span>`).join('')}</div>`).join('');
const flaps=[...board.querySelectorAll('.row')].map(r=>[...r.children]);
let done=false;const st0=performance.now();
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function preTick(){const k=Math.min(1,(performance.now()-st0)/(reduce?1:1500));
 rows.forEach((r,ri)=>{const txt=r[0].padEnd(W,' ').slice(0,W);flaps[ri].forEach((f,i)=>{const lock=k>(i/W)*.7+ri*.08+.1;f.textContent=lock||txt[i]===' '?txt[i]:CH[(Math.random()*36)|0]})});
 $('#pct').textContent=String(Math.round(k*100)).padStart(3,'0')+'%';
 if(k<1&&!done)requestAnimationFrame(preTick);else{const wait=()=>{if(done)return;if(window.__threeReady||DOC.classList.contains('no3d')||performance.now()-st0>8000)setTimeout(endPre,reduce?0:250);else requestAnimationFrame(wait)};wait()}}
function endPre(){if(done)return;done=true;pre.classList.add('done');DOC.classList.add('ready');setTimeout(()=>pre.remove(),1000)}
pre.addEventListener('click',endPre);preTick();setTimeout(endPre,9000);

/* ---------- 2D fallback ---------- */
const has3d=(()=>{try{const c=document.createElement('canvas');const g=c.getContext('webgl2');if(g){const x=g.getExtension('WEBGL_lose_context');x&&x.loseContext()}return !!g}catch(e){return false}})();
window.__no3d=()=>{if(DOC.classList.contains('three'))return;DOC.classList.add('no3d');const st=window.__rideST;if(st){st.kill(true);window.__rideST=null}window.ScrollTrigger&&ScrollTrigger.refresh()};
if(!has3d||!N)DOC.classList.add('no3d');
setTimeout(()=>{if(!window.__threeReady)window.__no3d()},15000);

/* ---------- ride timeline (in viewport heights) ---------- */
const ENTRY=3.0,TRAV=1.0,PAGES=1.05,PER=.5,TAIL=.4;
const pagesOf=s=>1+(s.image?1:0)+s.details.length;
const segs=[];let acc=ENTRY;J.stations.forEach((s,i)=>{const L=PAGES+PER*(pagesOf(s)-1)+TAIL;segs.push({i,t0:acc,t1:acc+TRAV,d1:acc+TRAV+L,L});acc+=TRAV+L});
const TOTAL=acc;
const ride=p=>{const v=Math.min(1,Math.max(0,p))*TOTAL;if(v<ENTRY||!segs.length)return{s:0,phase:'entry',u:Math.min(v,ENTRY),L:ENTRY,d:v/ENTRY,t:0,from:0};
 for(let k=0;k<segs.length;k++){const g=segs[k];if(v<g.t1)return{s:k+1,phase:'travel',t:(v-g.t0)/TRAV,from:k,u:0,L:0,d:0};if(v<g.d1||k===segs.length-1){const u=Math.min(v,g.d1)-g.t1;return{s:k+1,phase:'dwell',u,L:g.L,d:u/g.L,t:1,from:k}}}};
window.__ride=ride;
const pAt=(kind,a=0,b=0)=>{if(kind==='entry')return a/TOTAL;if(kind==='travel'){const g=segs[a];return g?(g.t0+TRAV*b)/TOTAL:0}if(kind==='dwell'){const g=segs[a-1];return g?(g.t1+b)/TOTAL:0}
 if(kind==='page'){const g=segs[a-1];return g?(g.t1+(b===0?.62:PAGES+PER*(b-1)+PER*.5))/TOTAL:0}return 0};
window.__metro={pAt,TOTAL,segs};

/* ---------- motion (GSAP + Lenis) ---------- */
if(!window.gsap||!window.ScrollTrigger){DOC.classList.remove('js');DOC.classList.add('no3d')}else{
gsap.registerPlugin(ScrollTrigger);
let lenis=null;
if(!reduce&&window.Lenis){lenis=new Lenis({lerp:.085,wheelMultiplier:.9,touchMultiplier:1.2});lenis.on('scroll',()=>ScrollTrigger.update());gsap.ticker.add(t=>lenis.raf(t*1000));gsap.ticker.lagSmoothing(0)}
window.__lenis=lenis;
const goY=(y,d=2.4)=>lenis?lenis.scrollTo(y,{duration:d}):scrollTo(0,y);
$$('a[href^="#"]').forEach(a=>a.addEventListener('click',e=>{const id=a.getAttribute('href');const t=id==='#top'?document.body:document.querySelector(id);if(!t)return;e.preventDefault();id==='#top'?goY(0,3):(lenis?lenis.scrollTo(t,{offset:-40,duration:1.6}):t.scrollIntoView())}));
const ok=!reduce;
if(!DOC.classList.contains('no3d')){
 let rawP=0,sP=0,lastPill='';
 const st=ScrollTrigger.create({trigger:'#ride',start:'top top',end:()=>'+='+innerHeight*TOTAL,pin:true,anticipatePin:1,onUpdate:self=>{rawP=self.progress}});
 window.__rideST=st;
 const pill=$('#pill'),intro=$('#intro'),lpB=$$('#lp button'),lpFill=$('#lpFill'),lpTr=$('#lpTr');
 const kk=ok?6:60;
 gsap.ticker.add((t,dt)=>{sP+=(rawP-sP)*(1-Math.exp(-Math.min(dt,50)/1000*kk));if(Math.abs(rawP-sP)<1e-5||window.__TEST)sP=rawP;window.__rideP=sP;
  const r=ride(sP);
  const io=r.phase==='entry'?1-Math.min(1,Math.max(0,(r.u-.75)/.35)):0;intro.style.opacity=io;intro.style.visibility=io<.01?'hidden':'visible';
  const nm=J.stations[r.s-1]?J.stations[r.s-1].name:'';
  const pt=r.phase==='entry'?'':r.phase==='dwell'?`${LBL.station} ${String(r.s).padStart(2,'0')} · ${nm}`:`${LBL.nextStation} · ${nm}`;
  if(pt!==lastPill){lastPill=pt;pill.textContent=pt;pill.style.opacity=pt?1:0}
  const pos=r.phase==='entry'?0:r.phase==='dwell'?r.s:r.from+Math.min(1,Math.max(0,(r.t-.1)/.9)),f=pos/Math.max(1,N);
  lpFill.style.width=`calc((100% - 16px) * ${f})`;lpTr.style.left=`calc(8px + (100% - 16px) * ${f})`;
  lpB.forEach((b,j)=>{b.classList.toggle('past',j<=pos+.001);b.classList.toggle('on',r.phase!=='travel'&&j===r.s)})});
 const yAt=p=>st.start+(st.end-st.start)*p;
 lpB.forEach((b,i)=>b.addEventListener('click',()=>goY(yAt(i?pAt('page',i,0):0))));
 $('#depart').addEventListener('click',()=>goY(yAt(pAt('page',1,0)),5));
 ScrollTrigger.create({trigger:'#end',start:'top bottom',end:'top 30%',scrub:true,onUpdate:s=>{window.__fade=s.progress}});
}else $('#depart').addEventListener('click',()=>{const t=$('#stops');lenis?lenis.scrollTo(t,{offset:-60}):t.scrollIntoView()});
}
}
