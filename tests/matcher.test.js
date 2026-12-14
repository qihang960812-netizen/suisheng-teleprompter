import test from 'node:test';
import assert from 'node:assert/strict';
import {normalize,rowsFor,ScriptMatch} from '../docs/reader/matcher.js';
test('中文分句、空行与全角文字',()=>{assert.deepEqual(rowsFor('你好，世界。\n\n下一句！'),['你好，世界。','下一句！']);assert.equal(normalize('ＡＩ，École！').join(''),'aiecole');});
test('跟读逐句前进，暂停或旧的识别结果不会退回',()=>{const m=new ScriptMatch(rowsFor('你好，世界。下一句是新的开始。'));const p=m.position('你好世界',0);assert.equal(p,4);assert.equal(m.lineAt(p),1);assert.equal(m.position('你好世界',p),null);assert.equal(m.position('下一句是新的开始',p),12);assert.equal(m.position('你好世界',12),null);});
test('重复段落优先在当前位置附近匹配',()=>{const m=new ScriptMatch(rowsFor('我们今天聊人工智能。我们今天聊人工智能。'));assert.equal(m.position('我们今天聊人工智能',0),9);assert.equal(m.position('我们今天聊人工智能',10),null);assert.equal(m.position('聊人工智能',15),18);});
test('短英语片段不会误跳，完整词组可以跟随',()=>{const m=new ScriptMatch(['Hello world, welcome home.']);assert.equal(m.position('he',0),null);assert.equal(m.position('hello world',0),10);assert.equal(m.position('unrelated phrase',0),null);});
test('空稿、结束位置和长稿的定位边界',()=>{assert.deepEqual(rowsFor(' \n！'),[]);assert.equal(new ScriptMatch([]).position('你好',0),null);const m=new ScriptMatch(['起点'+ '甲'.repeat(300)+'终点']);assert.equal(m.position('终点',0),null);assert.equal(m.position('终点',302),304);assert.equal(m.position('终点',304),null);});
