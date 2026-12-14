import {CueText,rowsFor,ScriptMatch} from './matcher.js?v=4';
import {listenForWords,listenForLevel} from './voice.js?v=4';
import {readProfile,encodeProfile,readFile,exportFile,key,draftKey} from './storage.js?v=4';
import {setupCamera,setupOffline} from './extras.js?v=4';

const $ = id => document.getElementById(id);
const app = $('app'), stage = $('stage'), lines = $('lines'), progress = $('progress');
const demo = "先深呼吸，\n看着镜头。\n我说快一点，\n字就跟快一点。\n说到这里，\n我想停一下。\n再接着说，\n它又跟上了。\n这一句，\n我想再读一遍。\n就像和朋友聊天，\n想到哪儿，\n说到哪儿。";
const defaults={font:34,spacing:160,anchor:24,flip:false};
const modes = {
  speech: ['语音跟读','wave','开始跟读','mic','由浏览器调用系统语音识别，可能需要联网。本应用不保存录音。'],
  voice: ['声控滚动','voice','开始声控','mic','在本机检测音量，不识别内容。环境嘈杂时可能误动。'],
  auto: ['定速滚动','pace','开始滚动','play','可在播放中拖动进度条，或轻点任意一行重新定位。']
};
let saved=true, data=null, draft=null, writeAllowed=true, initialSave=false;
try {
  const raw=localStorage.getItem(key);
  if (raw!==null) {
    data=JSON.parse(raw);
    if (typeof data?.script!=='string') throw new Error('Unknown saved document');
  }
  draft=localStorage.getItem(draftKey);
} catch { writeAllowed=saved=false; data=null; }
if(!data && location.protocol!=='file:') {
  try {
    const response=await fetch('./seed.json',{cache:'no-cache'});
    if (response.ok) {
      const value=await response.json();
      if (typeof value?.script==='string') {data=value;initialSave=true;}
    }
  }catch{}
}
let {config,source,cursor}=readProfile(data||{script:demo});
const requestedMode = new URLSearchParams(location.search).get("mode");
if (Object.hasOwn(modes, requestedMode)) {config.mode=requestedMode; if (location.protocol!=="file:") history.replaceState(null,"",location.pathname); }
let script=CueText.norm(source),match=null;
if (cursor>=script.length) cursor=0;
let rows=[], active=-1, size, step, lineY, offset, drawn=-1, sliding=false;
let running=false, finished=false, stopMic, startedAt=0, carried=0, readTimer, lastTick=0, nextFraction=0;
let noticeTimer, saveTimer, visualTimer, wakeLock, session=0, audible=false;
let previous='', lastSpeech='', ignorePrefix='', editableBackup='', resizeFrame=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=document.createElement('canvas').getContext('2d');
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
function save() {
  clearTimeout(saveTimer);
  try {
    if (!writeAllowed) return false;
    localStorage.setItem(key,JSON.stringify(encodeProfile(config,source,cursor)));
    saved=true;
  } catch {saved=false}
  return saved;
}
function scheduleSave() {clearTimeout(saveTimer);saveTimer=setTimeout(save,550)}
function note(t) { $('caption').textContent=t; }
function toast(t) {
  clearTimeout(noticeTimer);
  $('notice').textContent=t; $('notice').hidden=false;
  noticeTimer=setTimeout(()=>{$('notice').hidden=true},2300);
}
function idleNote() {
  if (!saved) return '当前无法保存，请保留一份稿件副本';
  if (draft!==null && draft!==source) return '有未完成的草稿 · 点编辑稿子继续';
  if (!script) return '支持粘贴文字或导入 TXT 稿件';
  if (finished) return '读完了，点下方按钮再来一遍';
  if (cursor || carried) return '已暂停 · 轻点任意一行可定位';
  if (source===demo) return '示例稿 · 轻点任意一行可定位';
  return script.length+' 字 · 轻点任意一行可定位';
}
function slideFill(input) {
  input.style.setProperty('--progress',(input.value-input.min)/(input.max-input.min)*100+'%');
}
function updateProgress() {
  progress.max=String(script.length||1);
  progress.value=String(cursor);
  slideFill(progress);
  const pct=Math.floor(cursor/(script.length||1)*100)+'%';
  $('percent').textContent=pct;
  progress.setAttribute('aria-valuetext',pct);
}
function layout() {
  if (!stage.clientHeight || !stage.clientWidth) return;
  const width = stage.clientWidth;
  const inset = parseFloat(getComputedStyle($('paper')).paddingLeft);
  size=Math.min(config.font,Math.floor(stage.clientHeight/2.2),Math.floor((width-inset*2)/3));
  size=Math.max(19,size);
  step=Math.round(size*config.spacing/100);
  const height=stage.clientHeight;
  lineY=Math.max(4,Math.min(height-step-4,Math.round(height*config.anchor/100-step/2)));
  stage.style.setProperty('--size',size+'px');
  stage.style.setProperty('--step',step+'px');
  stage.style.setProperty('--fadeTop',Math.max(0,lineY-4)+'px');
  stage.style.setProperty('--fadeBottom',Math.max(height*.65,lineY+step+2)+'px');
  $('band').style.top=lineY+'px';
  $('paper').classList.toggle('flipped',config.flip);
  canvas.font='590 '+size+'px "PingFang SC",-apple-system,BlinkMacSystemFont,"Microsoft YaHei",sans-serif';
  const maxWidth=width-2*inset-2;
  const widths=new Map();
  const measure=text=>{
    if(widths.has(text)) return widths.get(text);
    const width=canvas.measureText(text).width;
    if (widths.size<8000) widths.set(text,width);
    return width;
  };
  match=new ScriptMatch(rowsFor(source,maxWidth,measure));
  rows=match.rows;
  script=match.script;
  cursor=Math.min(cursor,script.length);
  $('empty').hidden=!!script;
  $('band').hidden=!script;
  $('toggle').disabled=$('home').disabled=progress.disabled=!script;
  lines.replaceChildren();
  drawn=-1;active=-1;
  render(false);
}
// Keep only the visible lines and a small buffer in the DOM for long scripts.
function paint(first,last) {
  for (const el of Array.from(lines.children)) {
    const n=Number(el.dataset.row);
    if (n < first || n > last) el.remove();
  }
  const present=new Map(Array.from(lines.children,e=>[Number(e.dataset.row),e]));
  const oldActive=active;
  for(let n=first;n<=last;n++){
    const row=rows[n];
    let el=present.get(n);
    if (!el) {
      el=document.createElement('div');
      el.className='row'; el.dataset.row=String(n);
      el.style.top=(n*step)+'px';
      el.textContent=row.text;
      lines.append(el);
    }
    const status=n===oldActive?'current':n<oldActive?'past':'upcoming';
    if (el.dataset.status!==status) {
      el.className='row '+status;
      el.dataset.status=status;
      if(status==='current') el.setAttribute('aria-current','true');
      else el.removeAttribute('aria-current');
      if (status!=='current') el.textContent=row.text;
    }
    if (n===oldActive && (el.dataset.shown!==String(cursor)+':'+status || !el.firstElementChild)) {
      let spoken='', amount=0;
      for(const char of row.text){
        const l=CueText.norm(char).length;
        if(amount+l>cursor-row.start) break;
        spoken+=char; amount+=l;
      }
      const part=document.createElement('span');
      part.className='said'; part.textContent=spoken;
      el.replaceChildren(part,document.createTextNode(row.text.slice(spoken.length)));
      el.dataset.shown=String(cursor)+':'+status;
    }
  }
}
function render(smooth=true) {
  if (!rows.length) { $('nextLine').hidden=true;updateProgress();return; }
  const current=match.lineAt(cursor);
  $('nextLine').hidden=current>=rows.length-1;
  const changed=active!==current;
  const canMove=smooth && active>=0 && Math.abs(current-active)<6 && !reduced.matches;
  active=current;
  const first=Math.max(0,active-Math.ceil(lineY/step)-6);
  const last=Math.min(rows.length-1,active+Math.ceil(stage.clientHeight/step)+6);
  if(drawn!==cursor || changed) paint(first,last);
  drawn=cursor;
  if (changed || !smooth || sliding) {
    offset=lineY-step*active;
    lines.style.transition=canMove?'transform 245ms cubic-bezier(.19,.72,.23,1)':'none';
    lines.style.transform='translate3d(0,'+offset+'px,0)';
  }
  updateProgress();
}
function position(p,smooth=true) {
  cursor=clamp(Math.round(p),0,script.length);
  render(smooth);
  finished=cursor===script.length;
  if(finished && running) pause();
  else if(!running) {controls();note(idleNote());}
  scheduleSave();
}
function seek(p,smooth=true) {
  ignorePrefix=lastSpeech;
  previous='';
  nextFraction=0;
  position(p,smooth);
}
function clock() {
  const elapsed=Math.floor((carried+(running?performance.now()-startedAt:0))/1000);
  $('timer').textContent=[Math.floor(elapsed/60),elapsed%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function controls() {
  const [label,iconName,playName,playIcon,help]=modes[config.mode];
  $('chooseMode').querySelector('span').textContent=label;
  $('chooseMode').querySelector('use').setAttribute('href','#'+iconName);
  $('toggle').querySelector('use').setAttribute('href','#'+(running?'pause':playIcon));
  $('toggle').querySelector('span').textContent=running?'暂停':finished?'再读一遍':(cursor||carried)?(config.mode==='speech'?'继续跟读':'继续滚动'):playName;
  app.classList.toggle('running',running);
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',String(b.dataset.mode===config.mode));
  $('modeNote').textContent=help;
  $('speedBox').hidden=config.mode==='speech';
  $('langBox').hidden=!$('speedBox').hidden;
}
function syncSettings() {
  for (const key of ['font','spacing','anchor','speed','lang']) {
    $(key).value=config[key];
    if (key!=='lang') slideFill($(key));
  }
  $('fontOut').textContent=config.font;
  $('spacingOut').textContent=(config.spacing/100).toFixed(2).replace(/0$/,'')+' 倍';
  $('anchorOut').textContent=config.anchor+'%';
  $('speedOut').textContent=config.speed+' 字/分';
  $('flip').checked=config.flip;
}
function reset() {
  pause();
  carried=0;
  seek(0,false);
  clock();save();
}
function toggleFocus() {
  const focused=app.classList.toggle('focused');
  $('focus').setAttribute('aria-pressed',String(focused));
  $('focus').setAttribute('aria-label',focused?'退出专注模式':'专注模式');
  $('focus').querySelector('use').setAttribute('href',focused?'#shrink':'#expand');
  layout();
}
function isHearing(on){app.classList.toggle('hearing',on)}
async function keepAwake(id) {
  try {
    const lock=await navigator.wakeLock.request('screen');
    if (id!==session || !running) await lock.release();
    else wakeLock=lock;
  } catch {}
}
function pause() {
  if (running) carried+=performance.now()-startedAt;
  running=false;session++;
  stopMic?.();stopMic=null;
  clearInterval(readTimer);clearTimeout(visualTimer);
  wakeLock?.release().catch(()=>{});wakeLock=null;
  audible=false;isHearing(false);controls();clock();save();note(idleNote());
}
function tick() {
  if (!running) return;
  const now=performance.now(), delta=Math.min(350,now-lastTick);
  lastTick=now;
  clock();
  if (sliding || config.mode==='speech' || (config.mode==='voice' && !audible)) return;
  nextFraction+=delta*config.speed/60000;
  if(nextFraction>=1) {
    const add=Math.floor(nextFraction);
    nextFraction-=add;
    position(cursor+add);
  }
}
function begin() {
  if (running || !script) return;
  if (finished || cursor>=script.length) reset();
  const id=++session;
  previous=lastSpeech=ignorePrefix='';
  running=true;startedAt=lastTick=performance.now();nextFraction=0;
  readTimer=setInterval(tick,85);controls();
  keepAwake(id);
  if (config.mode==='auto') {note(config.speed+' 字/分 · 轻点任意一行可定位');return;}
  note('正在接通麦克风…');
  const hooks={
    note(t){if(id===session)note(t)},
    error(t) {
      if (id!==session) return;
      pause();
      $('reason').textContent=t;
      if(!$('problem').open && !document.hidden) $('problem').showModal();
    },
    words(full,raw) {
      if (id!==session || sliding) return;
      isHearing(true);clearTimeout(visualTimer);
      visualTimer=setTimeout(()=>isHearing(false),570);
      lastSpeech=full;
      let text=full;
      if(ignorePrefix && full.startsWith(ignorePrefix)) text=full.slice(ignorePrefix.length);
      else ignorePrefix='';
      if (!text || previous===text) return;
      const to=match.position(text,cursor);
      previous=text;
      note('听到「'+raw+'」');
      if (to>cursor) position(to);
    },
    level(on) {
      if(id!==session || audible===on)return;
      audible=on;isHearing(on);note(on?'检测到声音 · '+config.speed+' 字/分':'正在等你继续读');
    }
  };
  const stop=config.mode==='speech'?listenForWords(config.lang,hooks):listenForLevel(hooks);
  if (id===session) stopMic=stop;
  else stop();
}
function openSheet(name) {
  if(running) pause();
  $(name).showModal();
}
function updateCount() {
  $('count').textContent=CueText.norm($('draft').value).length+' 字';
  $('undo').disabled=!editableBackup;
}
function autosaveDraft() {
  draft=$('draft').value;
  try {
    localStorage.setItem(draftKey,draft);
    $('editNote').textContent='草稿已保存在本机，点完成后开始提词。';
  } catch { $('editNote').textContent='本机存储空间不足，建议导出备份。'; }
  updateCount();
}
function discardDraft() {
  draft=null;
  try {localStorage.removeItem(draftKey)}catch{}
}
function replaceDraft(t) {
  if ($('draft').value) editableBackup=$('draft').value;
  $('draft').value=t;
  $('draft').focus();
  $('draft').setSelectionRange(t.length,t.length);
  autosaveDraft();
}
function openEditor() {
  editableBackup=draft!==null&&draft!==source?source:'';
  $('draft').value=draft??source;
  $('editNote').textContent=draft!==null?'已恢复草稿。点取消可放弃修改。':'草稿自动保存在本机，换行可手动断句。';
  updateCount();
  openSheet('editor');
  $('draft').focus();
  if (source===demo && draft===null) $('draft').select();
  else $('draft').setSelectionRange(0,0);
  $('draft').scrollTop=0;
  editorViewport();
}
function editorViewport() {
  if (!$('editor').open || !window.visualViewport) return;
  const viewport=window.visualViewport;
  $('editor').style.height=Math.min(760,innerHeight*.86,viewport.height-8)+'px';
  $('editor').style.bottom=Math.max(0,innerHeight-viewport.height-viewport.offsetTop)+'px';
}
window.visualViewport?.addEventListener('resize',editorViewport);
window.visualViewport?.addEventListener('scroll',editorViewport);
$('editor').addEventListener('close',()=>{window.scrollTo(0,0);requestAnimationFrame(layout)});
$('draft').addEventListener('input',autosaveDraft);
$('editor').querySelector('[data-close]').addEventListener('click',()=>{discardDraft();note(idleNote())});
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const file=$('file').files[0];
  if(!file)return;
  try{
    const text=await readFile(file);
    if(CueText.norm(text).length===0) throw new Error('请导入含有文字的稿件。');
    if($('editor').open)replaceDraft(text);
  }catch(e){$('editNote').textContent=e.message||'导入失败，请重试。'}
  finally{$('file').value=''}
};
$('export').onclick=async()=>{
  const text=$('draft').value;
  try{await exportFile(encodeProfile(config,text,text===source?cursor:0))}
  catch(e){if(e.name!=='AbortError')$('editNote').textContent='备份导出失败，请重试。'}
};
$('editForm').onsubmit=e=>{
  e.preventDefault();
  const text=$('draft').value.trim();
  if (text && !CueText.norm(text)) {
    $('editNote').textContent='请先输入一段可以朗读的文字。';
    $('draft').focus();return;
  }
  if(text!==source) {
    source=text;script=CueText.norm(text);
    cursor=carried=0;finished=false;layout();clock();controls();
  }
  const didSave=save();
  if(didSave)discardDraft();
  $('editor').close();
  toast(didSave?'已保存在本机':'无法保存，请导出一份稿件备份');
  note(idleNote());
};
$('paste').onclick=async()=>{
  try {
    const text=await navigator.clipboard.readText();
    if (!$('editor').open)return;
    if (!text.trim()) {$('editNote').textContent='剪贴板里还没有文字。';return;}
    replaceDraft(text);
  } catch {
    $('draft').focus();$('draft').select();
    $('editNote').textContent='已选中原稿，请长按输入框，选择粘贴。';
  }
};
$('clear').onclick=()=>replaceDraft('');
$('undo').onclick=()=>{const t=editableBackup;editableBackup='';replaceDraft(t)};
$('nextLine').onclick=()=>{if(rows[active+1])seek(rows[active+1].start)};
$('newScript').onclick=openEditor;
$('toggle').onclick=()=>running?pause():begin();
$('home').onclick=()=>{reset();toast('已回到开头')};
$('focus').onclick=toggleFocus;
$('edit').onclick=openEditor;
$('display').onclick=()=>openSheet('settings');
$('chooseMode').onclick=()=>openSheet('modes');
$('retry').onclick=()=>{$('problem').close();begin()};
$('alternative').onclick=()=>{$('problem').close();openSheet('modes')};
for(const b of document.querySelectorAll('[data-close]')) b.onclick=()=>b.closest('dialog').close();
for(const d of document.querySelectorAll('dialog')) d.addEventListener('click',e=>{
  const r=d.getBoundingClientRect();
  if (e.target===d && (e.clientY<r.top || e.clientY>r.bottom || e.clientX<r.left || e.clientX>r.right)) d.close();
});
for(const b of document.querySelectorAll('[data-mode]')) {
  b.onclick=()=>{config.mode=b.dataset.mode;controls();syncSettings();save()};
}
for (const key of ['speed','font','spacing','anchor','lang','flip']) {
  $(key).addEventListener('input',()=>{
    config[key]=key==='flip'?$(key).checked:key==='lang'?$(key).value:+$(key).value;
    syncSettings();scheduleSave();
    if(!['speed','lang'].includes(key)) {
      cancelAnimationFrame(resizeFrame);
      resizeFrame=requestAnimationFrame(layout);
    }
  });
}
$('defaults').onclick=()=>{Object.assign(config,defaults);syncSettings();layout();save()};
progress.oninput=()=>seek(+progress.value,false);
progress.onchange=()=>save();
let startY=0, initialRow=0, moved=false;
stage.addEventListener('pointerdown',e=>{
  if (!e.isPrimary || e.button!==0 || !rows.length || e.target.closest('button')) return;
  stage.setPointerCapture(e.pointerId);
  startY=e.clientY;initialRow=active;moved=false;sliding=true;
});
stage.addEventListener('pointermove',e=>{
  if (!sliding || !e.isPrimary) return;
  const delta=startY-e.clientY;
  if (Math.abs(delta)<9 && !moved) return;
  moved=true;
  const index=clamp(initialRow+Math.round(delta/step),0,rows.length-1);
  if(index!==active) seek(rows[index].start,false);
});
stage.addEventListener('pointerup',e=>{
  if (!sliding || !e.isPrimary)return;
  sliding=false;
  if (moved) {render(false);return}
  const tapped=document.elementFromPoint(e.clientX,e.clientY)?.closest('.row');
  if (tapped) {
    const n=Number(tapped.dataset.row);
    seek(rows[n].start);
    if (!running) note('已定位 · 点下方按钮开始');
  }
});
stage.addEventListener('pointercancel',()=>{sliding=false;render(false)});
let lastWheel=0;
stage.addEventListener('wheel',e=>{
  if(!rows.length || e.ctrlKey || Math.abs(e.deltaY)<3 || performance.now()-lastWheel<110)return;
  lastWheel=performance.now();seek(rows[clamp(active+Math.sign(e.deltaY),0,rows.length-1)].start);
},{passive:true});
document.addEventListener('keydown',e=>{
  if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey || e.target.tagName==='INPUT')return;
  if(e.key===' ' && !['BUTTON','A'].includes(e.target.tagName)) {e.preventDefault();$('toggle').click()}
  if(rows.length && (e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();seek(rows[clamp(active+(e.key==='ArrowUp'?-1:1),0,rows.length-1)].start)}
  if(e.key==='Escape' && app.classList.contains('focused'))toggleFocus();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',pause);
new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(layout)}).observe(stage);
syncSettings();controls();layout();clock();note(idleNote());
if (initialSave) save();
setupCamera();
setupOffline();
