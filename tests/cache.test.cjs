const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const base = 'https://example.test/suisheng-teleprompter/reader/';
const dir = path.join(__dirname,'../docs/reader');
const listeners = {}, stores = new Map();
let network=true,claimed=false,skip=false;
const canonical=x=> new URL(x.url||x,base).href;
const caches={
  async open(name){
    if (!stores.has(name)) {
      const memory=new Map();
      stores.set(name,{memory, async match(key){return memory.get(canonical(key))?.clone()},async put(key,value){memory.set(canonical(key),value)}});
    }
    return stores.get(name);
  },
  async keys(){return [...stores.keys()]},
  async delete(key){return stores.delete(key)}
};
const self={registration:{scope:base},location:new URL(base),clients:{claim:async()=>claimed=true},skipWaiting:async()=>skip=true,addEventListener:(key,f)=>listeners[key]=f};
async function fetch(req) {
  if (!network) throw Error('offline');
  const name=new URL(req.url).pathname.slice(new URL(base).pathname.length)||'index.html';
  assert(!name.includes('..'));
  return new Response(fs.readFileSync(path.join(dir,name)),{headers:{'Content-Type':name.endsWith('.js')?'application/javascript':name.endsWith('.html')?'text/html':'application/octet-stream'}});
}
(async()=>{
  const old=await caches.open('suisheng-reader:'+base+':0');
  await old.put('./',new Response('v2'));
  await caches.open('independent-data');
  vm.runInNewContext(fs.readFileSync(path.join(dir,'sw.js'),'utf8'),{self,caches,fetch,URL,Request,Response});
  function lifecycle(name) {let result;listeners[name]({waitUntil:p=>result=p});return result}
  await lifecycle('install');assert(skip);
  assert(stores.has('suisheng-reader:'+base+':0'));
  await lifecycle('activate');assert(claimed);
  assert(!stores.has('suisheng-reader:'+base+':0'));
  assert(stores.has('independent-data'));
  const fetchViaWorker=(url,mode='same-origin')=>{let result;listeners.fetch({request:{url:canonical(url),method:'GET',mode},respondWith:p=>result=p});return result};
  assert.match(await (await fetchViaWorker('./','navigate')).text(),/id="nextLine"/);
  network=false;
  const html=await (await fetchViaWorker('./','navigate')).text();
  assert.match(html,/id="nextLine"/);
  for (const route of ['./style.css?v=4','./app.js?v=4','./matcher.js?v=4','./storage.js?v=4','./voice.js?v=4','./extras.js?v=4','./seed.json','./manifest.webmanifest','./icon-180.png']) {
    assert((await fetchViaWorker(route))?.ok,route);
  }
  assert.equal(fetchViaWorker('https://unrelated.test/'),undefined);
  assert.equal(fetchViaWorker('./signin-with-chatgpt'),undefined);
  console.log('Verified simulated cache upgrade, offline reader and assets, online navigation, and isolated cache scope.');
})();
