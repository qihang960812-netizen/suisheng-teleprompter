const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
let t=0, amplitude=0, poll, stopped=false, disconnected=false, closed=false;
const track={stop(){stopped=true}};
const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
class AudioContextMock{
  async resume(){}
  async close(){closed=true}
  createMediaStreamSource(){return {connect(){},disconnect(){disconnected=true}}}
  createAnalyser(){return {getFloatTimeDomainData(buffer){for(let i=0;i<buffer.length;i++)buffer[i]=amplitude*Math.sin(2*Math.PI*i*200/44100)}}}
}
const sandbox={window:{AudioContext:AudioContextMock},navigator:{mediaDevices:{getUserMedia:async()=>stream}},performance:{now:()=>t},setInterval:fn=>(poll=fn,1),clearInterval:()=>{poll=null}};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../docs/reader/voice.js'),'utf8').replace(/^import .*$/m,'').replaceAll('export function','function'),sandbox);
let active;
const end=sandbox.listenForLevel({level:v=>active=v,note:()=>{},error:()=>assert.fail('unexpected sound mode error')});
setImmediate(()=>{
  function frames(count,level){amplitude=level;for(let i=0;i<count;i++){t+=45;poll()}}
  frames(12,.0003);assert.equal(active,false);
  frames(5,.09);assert.equal(active,true);
  frames(3,0);assert.equal(active,true);
  frames(5,0);assert.equal(active,false);
  frames(20,.05);assert.equal(active,true);
  end();assert(stopped && closed && disconnected && !poll);
  console.log('Sound-activated mode checks passed for quiet, speech-like input, short gap, pause, restart and microphone release.');
});
