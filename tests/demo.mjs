import test from 'node:test';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {start} from '../apps/server/index.ts';

const root = 'apps/aiui/';
const config = JSON.parse(readFileSync(root+'app.json'));
const ink = readFileSync(root+config.pages[0]+'.ink','utf8');
const source = ink.split('<script setup>')[1].split('</script>')[0];
async function load(port) {
  const script = source.replace(':8787/', ':'+port+'/');
  const {default: page} = await import('data:text/javascript,'+encodeURIComponent(script));
  page.setData = patch => Object.assign(page.data,patch);
  return page;
}

test('offline tap cycles through three scenes',async () => {
  const page = await load(0);
  const action = ink.match(/bindtap="(\w+)"/)[1];
  for (const title of ['购车政策','竞品沟通','张先生']) {
    page[action]();
    assert.ok(page.data.card.title.startsWith(title));
  }
});

test('Studio temple tap advances exactly once per GlobalHook / Enter pair',async () => {
  const page = await load(1);
  for (const i of [0,1,2]) {
    page.onKeyUp({code:'GlobalHook'});
    assert.equal(page.data.index,i);
    let prevented = false;
    page.onKeyUp({code:'Enter',preventDefault(){ prevented = true; }});
    assert.ok(prevented);
    assert.equal(page.data.index,(i+1)%3);
  }
});

test('missing secret fails closed',()=>assert.throws(()=>start(0,''),/CONTROL_TOKEN/));

test('panel, pairing isolation, authentication, receipts and disconnect',{timeout:8000},async t=>{
  const token=randomBytes(32).toString('hex');
  const server=start(0,token);
  await once(server,'listening');
  const port=server.address().port;
  const base='http://127.0.0.1:'+port;
  const a=await load(port);
  const b={...a,data:{...a.data},setData(patch){ Object.assign(this.data,patch); }};
  t.after(()=>{ a.onUnload(); b.onUnload(); server.close(); });
  const panel=await (await fetch(base)).text();
  const paths=Array.from(panel.matchAll(/data-path="([^"]+)"/g),m=>m[1]);
  assert.deepEqual(paths,['/arrival','/policy','/competitor']);
  assert.equal(panel.includes(token),false);
  assert.equal((await (await fetch(base+'/health')).json()).ok,true);
  for(const page of [a,b]) {
    page.onShow();
    await once(page.socket,'message');
    assert.match(page.data.status,/^配对码 [0-9a-f]{8}$/);
  }
  assert.notEqual(a.data.status,b.data.status);
  const device=a.data.status.slice(-8);
  const post=(path,code=device,auth=token)=>fetch(base+path,{
    method:'POST',headers:{Authorization:'Bearer '+auth,'X-Device':code}
  });
  assert.equal((await post('/other')).status,404);
  assert.equal((await post(paths[1],device,'invalid')).status,401);
  assert.equal((await post(paths[1],'not-a-device')).status,409);
  for (const i of [2,1,0]) {
    const result=await (await post(paths[i])).json();
    assert.equal(result.ack,true);
    assert.equal(result.index,i);
    assert.ok(result.roundTripMs>=0);
    assert.equal(a.data.index,i);
    assert.equal(b.data.index,0);
  }
  const closed=once(a.socket,'close');
  a.onHide();
  await closed;
  assert.equal((await post(paths[1])).status,409);
  a.onShow();
  await once(a.socket,'message');
  assert.notEqual(a.data.status.slice(-8),device);
  for(let i=0;i<40;i++) await post(paths[0],'expired');
  assert.equal((await post(paths[0])).status,429);
});

test('no page receipt is reported as timeout, not delivery',{timeout:6000},async t=>{
  const token=randomBytes(32).toString('hex');
  const server=start(0,token);
  await once(server,'listening');
  const port=server.address().port;
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws');
  t.after(()=>{ws.close();server.close();});
  const [event]=await once(ws,'message');
  const result=await fetch('http://127.0.0.1:'+port+'/policy',{
    method:'POST',headers:{Authorization:'Bearer '+token,'X-Device':JSON.parse(event.data).code}
  });
  assert.equal(result.status,504);
  assert.equal((await result.json()).ack,false);
});

test('ASR via wakeup and slide, interim, final and unmatched input',async t=>{
  const page=await load(2);
  class Mock {
    start(){ assert.equal(this.lang,'zh-CN'); }
    abort(){ this.aborted=true; this.onend(); }
    say(transcript,isFinal=true){this.onresult({resultIndex:0,results:[{0:{transcript},isFinal}]});}
  }
  globalThis.SpeechRecognition=Mock;
  t.after(()=>{ page.onHide();delete globalThis.SpeechRecognition; });
  page.onVoiceWakeup();
  page.recognition.say('优惠',false);
  assert.equal(page.data.index,0);
  page.recognition.say('小米 YU7 怎么样？');
  assert.equal(page.data.index,2);
  for(const [phrase,index] of [['现在有什么优惠政策',1],['之前看过什么车',0],['对比配置',2],['天气怎么样',2]]) {
    page.onKeyUp({code:'ArrowDown',preventDefault(){}});
    page.recognition.say(phrase);
    assert.equal(page.data.index,index);
  }
  assert.match(page.data.voice,/未匹配/);
  page.listen();
  page.recognition.onerror({error:'network'});
  assert.match(page.data.voice,/network/);
  page.listen();
  const stale=page.recognition;
  page.listen();
  assert.ok(stale.aborted);
  stale.say('客户');
  assert.equal(page.data.index,2);
  page.listen();
  const active=page.recognition;
  page.onHide();
  assert.ok(active.aborted);
});

test('ASR unsupported, denied and stalled sessions',async t=>{
  const page=await load(3);
  page.listen();
  assert.match(page.data.voice,/未提供/);
  t.mock.timers.enable({apis:['setTimeout']});
  globalThis.SpeechRecognition=class {start(){throw Error();} abort(){}};
  t.after(()=>{delete globalThis.SpeechRecognition;});
  page.listen();
  assert.match(page.data.voice,/启动失败/);
  globalThis.SpeechRecognition=class {start(){} abort(){this.aborted=true;}};
  page.listen();
  const stalled=page.recognition;
  t.mock.timers.tick(15001);
  assert.ok(stalled.aborted);
  assert.match(page.data.voice,/超时/);
});
