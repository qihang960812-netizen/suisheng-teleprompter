const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const parts=fs.readFileSync('docs/main.js','utf8').split('const durationText=timer.textContent;')[1].split('const jumps=')[0];
const get=()=>{
 const events={},timer={textContent:'00:54'},trailer={src:'https://example.test/movie.mp4',readyState:0,seekable:{length:0},currentTime:0,play:async()=>{},pause(){},load(){},addEventListener(k,f){events[k]=f}};
 const ctx={timer,trailer,dialog:{open:true},fetch:async()=>{ctx.calls++;return {ok:true,blob:async()=>({})}},calls:0,URL:{createObjectURL(){return 'blob:test'}}};
 vm.createContext(ctx);vm.runInContext('const durationText=timer.textContent;'+parts,ctx);return {ctx,timer,trailer,events};
};
test('首帧未就绪时连续点章节，只定位最后一次且不重复下载',async()=>{
 const {ctx,timer,trailer,events}=get();await ctx.playChapter(13.3);await ctx.playChapter(35);
 assert.equal(ctx.calls,0);assert.equal(timer.textContent,'正在定位…');trailer.readyState=1;
 trailer.seekable={length:1,start:()=>0,end:()=>54};events.loadedmetadata();assert.equal(trailer.currentTime,35);
 assert.equal(timer.textContent,'00:54');assert.equal(ctx.calls,0);trailer.readyState=3;events.canplay();assert.equal(ctx.calls,0);
});
test('不提供分段请求的主机只取一次可跳转副本',async()=>{
 const {ctx,trailer}=get();trailer.readyState=3;await ctx.playChapter(35);await ctx.playChapter(44);assert.equal(ctx.calls,1);assert.equal(trailer.src,'blob:test');assert.equal(trailer.currentTime,44);
});
test('关闭影片后不会补播未就绪的章节',async()=>{
 const {ctx,trailer,events}=get();await ctx.playChapter(44);ctx.dialog.open=false;trailer.readyState=4;events.canplay();assert.equal(ctx.calls,0);assert.equal(trailer.currentTime,0);
});
