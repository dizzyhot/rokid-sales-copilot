import test from 'node:test';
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

test('panel sends all three events to the actual page script', {timeout:5000}, async t => {
  const server = start(0);
  t.after(()=>server.close());
  await once(server,'listening');
  const port = server.address().port;
  const base = 'http://127.0.0.1:'+port;
  const panel = await (await fetch(base)).text();
  const routes = Array.from(panel.matchAll(/data-path="([^"]+)"/g), m=>m[1]);
  assert.deepEqual(routes,['/arrival','/policy','/competitor']);
  const post = path => fetch(base+path,{method:'POST',headers:{'X-Demo':'1',Origin:base}});
  assert.equal((await post('/unknown')).status,404);
  assert.equal((await fetch(base+'/arrival',{method:'POST'})).status,403);
  assert.equal((await (await post(routes[0])).json()).sent,0);
  const page = await load(port);
  t.after(()=>page.onUnload());
  page.onShow();
  const socket = page.socket;
  await once(socket,'open');
  assert.equal(page.data.status,'已连接');
  for (const i of [2,1,0]) {
    const received = once(socket,'message');
    assert.deepEqual(await (await post(routes[i])).json(),{index:i,sent:1});
    await received;
    assert.equal(page.data.index,i);
    assert.equal(page.data.number,i+1);
  }
  const closed = once(socket,'close');
  page.onHide();
  await closed;
  assert.equal((await (await post(routes[0])).json()).sent,0);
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
