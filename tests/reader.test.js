import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CueText,rowsFor,ScriptMatch} from '../docs/reader/matcher.js';
import {readProfile,encodeProfile,readFile,key} from '../docs/reader/storage.js';
import {listenForWords} from '../docs/reader/voice.js';
const doc='这是连续的长段落，今天我们准备测试一行一行的口播效果。\n等你停下来，再接着读。结束前，看看 AI 和 iPhone 的混合文本，还有 2026 年 12 月的新内容。';
const measure=t=>Array.from(t).reduce((sum,c)=>sum+(/[a-z0-9 ]/i.test(c)?.56:1),0);
test('多种字号、横竖屏和原稿均不溢出，进度与字符一一对应',()=>{
  const {script}=JSON.parse(fs.readFileSync(new URL('../docs/reader/seed.json',import.meta.url),'utf8'));
  for (const source of [script,doc,doc.repeat(45)])for (const width of [4,5.2,7,9,10.5,14,23]) {
    const lines=rowsFor(source,width,measure);
    const m=new ScriptMatch(lines);
    assert.equal(m.script,CueText.norm(source));
    assert(lines.every(t=>measure(t)<=width));
    for(let i=0;i<m.rows.length;i++) {
      const r=m.rows[i];
      assert.equal(m.lineAt(r.start),i);
      assert.equal(m.lineAt(r.end-1),i);
      if(i>0)assert.equal(m.rows[i-1].end,r.start);
    }
  }
});
test('旧版稿件、空稿与设置往返保存',()=>{
  assert.equal(key,'suisheng.reader.v1');
  for(const script of ['',doc,doc.repeat(600)]) {
    const old={script,locale:'en-US',fontSize:40,speed:165,mirror:true};
    const {source,config}=readProfile(old);
    const next=encodeProfile(config,source,12);
    for(const k of Object.keys(old))assert.equal(next[k],old[k]);
    assert.deepEqual(readProfile(next),{source,config,cursor:12});
  }
});
test('旧版备份和 TXT 仍可导入',async()=>{
  assert.equal(await readFile(new File([JSON.stringify({script:doc})],'old.json')),doc);
  assert.equal(await readFile(new File([doc],'script.txt')),doc);
  await assert.rejects(readFile(new File(['{}'],'invalid.json')));
});
test('漏字、同音、停顿和跳句可以正确定位',()=>{
  const m=new ScriptMatch(['现在，跟我读。','我说得快一点，','字就跟得快一点。','停下来，喝口水。','等我接着说。']);
  assert.equal(m.position('现在跟我读',0),5);
  assert.equal(m.position('',5),null);
  assert.equal(m.position('现在跟我读',5),null);
  assert.equal(m.position('我说的快一点',5),11);
  assert.equal(m.position('停下来喝口水',11),24);
  assert.equal(m.position('等我接著說',24),29);
});
test('带识别中间结果的语音会话跟到末行，暂停后不再写入结果',()=>{
  const m=new ScriptMatch(['窗外下着雨。','窗边开了花。','风已经停了。']);
  let engine,cur=0,aborted=false;
  globalThis.window={webkitSpeechRecognition:class {
    constructor(){engine=this}
    start(){this.onstart()}
    abort(){aborted=true;this.onend()}
  }};
  const stop=listenForWords('zh-CN',{note(){},words(t){cur=m.position(t,cur)??cur},error:e=>assert.fail(e)});
  const say=t=>engine.onresult({results:[[{transcript:t}]]});
  assert(engine.interimResults && engine.continuous);
  say('窗外');assert.equal(cur,2);
  say('窗外下着雨');assert.equal(m.lineAt(cur),1);
  say('窗外下着雨窗边开了花');assert.equal(m.lineAt(cur),2);
  say('风已经停了');assert.equal(cur,m.script.length);stop();assert(aborted);
  cur=0;say('窗外下着雨');assert.equal(cur,0);delete globalThis.window;
});
