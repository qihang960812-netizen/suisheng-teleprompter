(() => {
'use strict';
const $=s=>document.querySelector(s);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const rows=['先深呼吸，','看着镜头。','我说快一点，','字就跟快一点。','说到这里，','我想停一下。','再接着说，','它又跟上了。','这一句，','我想再读一遍。','就像和朋友聊天，','想到哪儿，','说到哪儿。'];
const lengths=rows.map(x=>x.length-1);
const starts=lengths.map((_,i)=>lengths.slice(0,i).reduce((a,b)=>a+b,0));
const total=starts.at(-1)+lengths.at(-1);
const dialog=$('#cinema'), trailer=$('#trailer');
// Chapter controls stay in sync with both playback and native seeking.
const chapters=[
  [0,'开场'],[5.8,'语音跟读'],[13.3,'点行重读'],[18,'声控滚动'],
  [21.4,'定速滚动'],[25,'字号'],[29.8,'粘贴稿件'],[35,'读稿线'],[39.9,'左右镜像'],[44,'专注模式']
];
const nav=document.querySelector('#chapters');
const timer=$('.filmFoot span span');
const durationText=timer.textContent;
let seekId=0, localCopy, pendingTime=null;
function canPlayAt(t){
 const ranges=trailer.seekable;
 for(let i=0;i<ranges.length;i++){
  if(ranges.start(i)<=t && t<=ranges.end(i))return true;
 }
 return t===0;
}
async function playChapter(time){
 const id=++seekId;
 pendingTime=null;
 timer.textContent=durationText;
 // The seekable ranges are initially empty even on hosts with byte ranges.
 // Keep the native request and the most recent tap until the player is ready.
 if(time>0 && /^https?:/.test(trailer.src) && trailer.readyState<2 && !canPlayAt(time)){
  pendingTime=time;
  timer.textContent='正在定位…';
  trailer.play().catch(()=>{});
  return;
 }
 // HTTP servers without byte ranges cannot seek reliably. Load a seekable
 // copy only on demand, keeping the native stream for normal playback.
 if(/^https?:/.test(trailer.src)&&!canPlayAt(time)){
  trailer.pause();
  timer.textContent='正在定位…';
  try{
   localCopy??=fetch(trailer.src).then(response=>{
    if(!response.ok)throw new Error('Film unavailable');
    return response.blob();
   }).then(file=>URL.createObjectURL(file));
   const src=await localCopy;
   if(id!==seekId||!dialog.open)return;
   trailer.src=src;
   trailer.load();
  }catch{
   localCopy=null;
   if(id!==seekId||!dialog.open)return;
   timer.textContent='请重试';
   return;
  }
 }
 timer.textContent=durationText;
 trailer.currentTime=time;
 trailer.play().catch(()=>{});
}
function resumeChapter(){
 if(pendingTime===null||!dialog.open)return;
 if(trailer.readyState>=2||canPlayAt(pendingTime))playChapter(pendingTime);
}
for(const event of ['loadedmetadata','loadeddata','canplay','playing'])trailer.addEventListener(event,resumeChapter);
trailer.addEventListener('error',()=>{pendingTime=null;timer.textContent='加载失败'});
const jumps=chapters.map(([time,label])=>{
 const button=document.createElement('button');
 const digits='0:'+String(Math.round(time)).padStart(2,'0');
 button.textContent=label;
 button.setAttribute('aria-label','跳到'+digits+' '+label);
 button.title=digits+' '+label;
 button.addEventListener('click',()=>playChapter(time));
 nav.append(button);
 return button;
});
let currentChapter=-1;
function syncChapter(){
 const k=chapters.findLastIndex(([t])=>t<=trailer.currentTime+.015);
 if(currentChapter===k)return;
 currentChapter=k;
 for(let idx=0;idx<jumps.length;idx++)jumps[idx].setAttribute('aria-current',String(idx===k));
 if(k>=0&&dialog.open){
  const b=jumps[k],r=b.getBoundingClientRect(),clip=nav.getBoundingClientRect();
  if(r.left<clip.left||r.right>clip.right)nav.scrollBy({left:r.left-clip.left-clip.width/2+r.width/2,behavior:reduced.matches?'instant':'smooth'});
 }
}
trailer.addEventListener('timeupdate',syncChapter);
trailer.addEventListener('seeked',syncChapter);
syncChapter();

for(const b of document.querySelectorAll('[data-watch]')) b.addEventListener('click',()=>{
 dialog.showModal();trailer.currentTime=0;trailer.play().catch(()=>{});
});
$('#closeFilm').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{if(e.target===dialog) dialog.close()});
dialog.addEventListener('close',()=>{seekId++;pendingTime=null;timer.textContent=durationText;trailer.pause();trailer.currentTime=0});
if(location.protocol==='file:') trailer.querySelector('track')?.remove();

// Project the live CSS display onto the four measured corners of the rendered device.
const quad=[[523.57265,194.91184],[1257.69659,289.72542],[860.26134,1968.9153],[108.81224,1785.01664]];
function alignDisplay(){
 const shell=$('.shell'), screen=$('.display');
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=quad;
 const u=x1-x2,v=x3-x2,w=x0-x1+x2-x3,a=y1-y2,b=y3-y2,c=y0-y1+y2-y3;
 const g=(w*b-v*c)/(u*b-v*a),h=(u*c-w*a)/(u*b-v*a);
 const k=shell.clientWidth/1400, W=392,H=831;
 const m=[k*(x1-x0+g*x1)/W,k*(y1-y0+g*y1)/W,0,g/W,
 k*(x3-x0+h*x3)/H,k*(y3-y0+h*y3)/H,0,h/H,0,0,1,0,k*x0,k*y0,0,1];
 screen.style.transform='matrix3d('+m.join(',')+')';
 screen.style.visibility='visible';
}
alignDisplay();
new ResizeObserver(alignDisplay).observe($('.shell'));
const notes=[0,1,0,2,5,3,6,4,5,2,4,7,4,2,5,8,4,2,3,1,0];
for(const [i,n] of notes.entries()){
 const img=new Image();img.src='media/note'+n+'.webp';img.alt='';
 img.style.setProperty('--lag',Math.abs(i-10)*.036+'s');img.style.setProperty('--slide',(10-i)*7+'px');
 img.style.setProperty('--alpha',i===0||i===20 ? .68 : .95);
 $('.air').append(img);
}
for(const m of document.querySelectorAll('.level')){
 for(const [n,h] of [13,20,15,23,12].entries()){
  const bar=document.createElement('i');bar.style.cssText='--rise:'+h+'px;--delay:-'+n*.26+'s';m.append(bar);
 }
}
function makeLines(element,handler){
 const nodes=rows.map((line,i)=>{
   const node=document.createElement(handler?'button':'div');
   node.className='read-line';
   if(handler){node.addEventListener('click',()=>handler(i));node.tabIndex=-1;node.setAttribute('aria-label','从「'+line+'」重读')}
   node.textContent=line;element.append(node);return node;
 });
 let line=-1,spoken=-1;
 const draw=(n,s,instant=false)=>{
  if(instant){element.style.transition='none';}
  if(line!==n || instant){
   element.style.transform='translateY(calc(var(--line) * '+(-n)+'))';
   nodes.forEach((node,i)=>{
    node.className='read-line'+(i<n?' old':i===n?' lit':'');
    if(handler){
     node.tabIndex=i===n?0:-1;
     node.setAttribute('aria-current',String(i===n));
    }
    if(i!==n&&i===line)node.textContent=rows[i];
   });
   line=n;spoken=-1;
  }
  if(s!==spoken){
   const part=document.createElement('em');part.textContent=rows[n].slice(0,s);
   nodes[n].replaceChildren(part,document.createTextNode(rows[n].slice(s)));spoken=s;
  }
  if(instant){void element.offsetHeight;element.style.transition=''}
 };
 if(handler)element.addEventListener('keydown',e=>{
  if(!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();const n=Math.max(0,Math.min(rows.length-1,line+(e.key==='ArrowDown'?1:-1)));handler(n);nodes[n].focus({preventScroll:true});
 });
 return draw;
}
const paintPhone=makeLines($('#spoken'));
const metronome=$('#smallMeter');
const second=n=>String(n).padStart(2,'0');
const hero=$('#product');
let heroIn=true, sampleIn=false,heroPlaying=!reduced.matches,heroTime=0;
const timing=[0,1830,3260,4770,6820,9700,11240,13600];
function showHero(){
 let j=timing.findLastIndex(t=>t<=heroTime); j=Math.max(0,Math.min(j,timing.length-2));
 const n=j+2,elapsed=heroTime-timing[j],dur=timing[j+1]-timing[j];
 const held=j===3&&elapsed>760&&elapsed<2160;
 const s=Math.max(0,Math.min(lengths[n],Math.floor((j===3?elapsed-Math.max(0,Math.min(1400,elapsed-760)):elapsed)*(lengths[n]+1)/(j===3?dur-1400:dur))));
 paintPhone(n,s,heroTime<160);
 const heard=rows[n].slice(0,s)||rows[n-1].slice(0,-1);
 $('#heard').textContent=heroPlaying?'听到「'+heard+'」':'轻点任意一行可定位';
 $('#secs').textContent='00:'+second(Math.floor(heroTime/1000)+3);
 const percent=Math.round((starts[n]+s)/total*100)+'%';$('#pct').textContent=percent;
 $('.track i').style.width=percent;metronome.classList.toggle('active',!held&&heroPlaying);
}
const pausePreview=document.createElement('button');
pausePreview.className='motionToggle';
hero.removeAttribute('role');hero.removeAttribute('aria-label');
hero.append(pausePreview);
function syncHero(){
 const label=(heroPlaying?'暂停':'播放')+'手机界面演示';
 pausePreview.setAttribute('aria-label',label);pausePreview.title=label;
 $('.transport b').innerHTML='<svg><use href="#'+(heroPlaying?'pause':'play')+'"/></svg>'+(heroPlaying?'暂停':'继续跟读');
 showHero();
}
pausePreview.onclick=()=>{heroPlaying=!heroPlaying;syncHero()};syncHero();
const details={
 speech:['读到哪个字，就跟到哪个字。','按稿子练习时，语音识别会找到你正在读的位置。想重来，轻点那一行就好。','语音跟读'],
 voice:['开口就走，安静就停。','临时加上几句自己的话也没关系。声控只听音量，有声音就按设定的速度往下走。','声控滚动'],
 auto:['不用开麦，语速由你定。','拖动滑杆，试出舒服的语速。定速模式会按每分钟的字数往下走，适合计时排练。','定速滚动']
};
let mode='speech',playing=!reduced.matches,pos=starts[2],wait=0,quiet=false,first=true,rate=180;
const rateBar=$('#rate'),toggle=$('#playSample'),meter=$('#bigMeter'),activity=$('#activity');
const paintSample=makeLines($('#sampleLines'),i=>{pos=starts[i];wait=0;quiet=false;showDemo()});
function showDemo(now=false){
 const n=Math.max(0,starts.findLastIndex(start=>start<=pos)),count=Math.floor(pos-starts[n]);
 paintSample(n,count,now);meter.classList.toggle('active',mode!=='auto'&&playing&&!quiet&&sampleIn);
 activity.textContent=!playing?'已暂停':mode==='auto'?'定速演示':quiet?'停顿中':mode==='speech'?'模拟跟读':'模拟有声';
}
function playState(){
 const label=playing?'暂停演示':'播放演示';toggle.setAttribute('aria-label',label);toggle.title=label;
 toggle.querySelector('use').setAttribute('href',playing?'#pause':'#play');showDemo();
}
function move(dt){
 if(wait>0){wait-=dt;quiet=wait>0;showDemo();return}
 quiet=false;
 const n=starts.findLastIndex(t=>pos>=t);
 const speed=mode==='speech'?[3.5,3.3,4.8,5.1,2.9,2.7,3.5,4.6,2.4,3.6,3.8,3.6,3.5][n]:rate/60;
 const old=pos;pos+=dt*speed/1000;
 if(mode!=='auto'){
  const stopAt=starts[5]+3;
  if(old<stopAt&&pos>=stopAt){wait=1850;quiet=true}
  if(mode==='voice'&&old<starts[3]+3&&pos>=starts[3]+3){wait=1160;quiet=true}
 }
 if(pos>=total){pos=0;wait=mode==='auto'?0:600;showDemo(true);return}
 showDemo();
}
toggle.onclick=()=>{playing=!playing;playState()};
$('.replay').onclick=()=>{pos=0;wait=0;quiet=false;showDemo(true)};
rateBar.oninput=()=>{rate=+rateBar.value;$('#rateLabel').textContent=rate+' 字/分'};
function choose(m,init=false){
 mode=m;const [title,desc,name]=details[m];
 for(const btn of document.querySelectorAll('[data-mode]'))btn.setAttribute('aria-pressed',String(btn.dataset.mode===m));
 $('#demoTitle').textContent=title;$('#demoCopy').textContent=desc;$('#openMode').textContent='使用'+name;
 $('#openMode').href='reader/index.html?mode='+m;
 $('#variable').hidden=m==='speech';$('#lesson').hidden=m!=='speech';meter.hidden=m==='auto';
 if(!init){pos=starts[2];quiet=false;wait=0;playing=!reduced.matches}
 showDemo(true);playState();
}
for(const btn of document.querySelectorAll('[data-mode]'))btn.onclick=()=>choose(btn.dataset.mode);
choose(mode,true);
const observer=new IntersectionObserver(entries=>{
 for(const entry of entries){
  if(entry.target===hero)heroIn=entry.isIntersecting;
  else {sampleIn=entry.isIntersecting;if(sampleIn&&first){first=false;showDemo(true)}}
 }
},{threshold:.1});
observer.observe(hero);observer.observe($('#preview'));
reduced.addEventListener('change',()=>{heroPlaying=playing=!reduced.matches;syncHero();playState()});
let time=performance.now();
setInterval(()=>{
 const now=performance.now(),dt=Math.min(160,now-time);time=now;
 if(document.hidden||dialog.open)return;
 if(heroIn&&heroPlaying){heroTime=(heroTime+dt)%timing.at(-1);showHero()}
 if(sampleIn&&playing)move(dt);
},64);

// A link shared from GitHub opens the same chapter player as the hero button.
function openFilmLink(){
  if(location.hash==='#film' && !dialog.open) document.querySelector('.actions [data-watch]').click();
}
window.addEventListener('hashchange',openFilmLink);
dialog.addEventListener('close',()=>{
  if(location.hash==='#film') history.replaceState(null,'',location.pathname+location.search);
});
openFilmLink();
})();
