// Preserve the installed app's data model and original key for existing users.
export const key='suisheng.reader.v1';
export const draftKey=key+'.draft';
const defaults={font:34,spacing:160,anchor:24,flip:false,mode:'speech',lang:'zh-CN',speed:165};
const limit=(n,min,max,fallback)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;

export function readProfile(data={}) {
  const c={...defaults};
  c.font=limit(data.fontSize,20,64,c.font);
  c.speed=limit(data.speed,45,480,c.speed);
  c.spacing=limit(data.spacing,130,210,c.spacing);
  c.anchor=limit(data.anchor,12,62,c.anchor);
  c.flip=data.mirror===true;
  if (['zh-CN','zh-HK','zh-TW','en-US'].includes(data.locale)) c.lang=data.locale;
  if (['speech','voice','auto'].includes(data.mode)) c.mode=data.mode;
  return {config:c,source:data.script,cursor:Number.isSafeInteger(data.pos)&&data.pos>0?data.pos:0};
}
export function encodeProfile(c,script,pos) {
  return {script,fontSize:c.font,speed:c.speed,locale:c.lang,mirror:c.flip,spacing:c.spacing,anchor:c.anchor,mode:c.mode,pos};
}
export async function readFile(file) {
  if(file.size>5e6)throw new Error('请导入 5 MB 以内的文稿。');
  const content=await file.arrayBuffer(),bytes=new Uint8Array(content);
  const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
  let text;
  try {text=new TextDecoder(encoding,{fatal:true}).decode(content)}
  catch{throw new Error('请导入 UTF-8 或 UTF-16 格式的文本。')}
  if(file.name.toLowerCase().endsWith('.json')){
    try { text=JSON.parse(text).script; } catch { text=null; }
    if(typeof text!=='string') throw new Error('备份里没有可读的稿件。');
  }
  return text;
}
export async function exportFile(data) {
  const file=new File([JSON.stringify(data,null,2)],'随声提词-备份.json',{type:'application/json'});
  if(navigator.canShare?.({files:[file]})) {
    await navigator.share({files:[file],title:'随声提词备份'});
  } else {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(file);a.download=file.name;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }
}
