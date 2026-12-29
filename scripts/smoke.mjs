import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';

export async function verify(base, secret) {
  assert.ok(/^[a-f0-9]{64}$/.test(secret),'Invalid control token format');
  const url = new URL(base);
  assert.ok(url.protocol === 'https:' || url.origin === 'http://127.0.0.1:8787');
  const options = () => ({redirect:'error',signal:AbortSignal.timeout(8000)});
  const health = await fetch(new URL('/health',url),options());
  assert.equal(health.status,200);
  assert.equal((await health.json()).service,'rokid-sales-copilot');
  const endpoint = new URL('/ws',url);
  endpoint.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(endpoint);
  const receive = async () => {
    const [event] = await once(socket,'message',{signal:AbortSignal.timeout(8000)});
    return JSON.parse(event.data);
  };
  try {
    const {code,type} = await receive();
    assert.equal(type,'pair');
    assert.match(code,/^[0-9a-f]{8}$/);
    async function send(path, auth) {
      return fetch(new URL(path,url),{...options(),method:'POST',headers:{'X-Device':code,Authorization:'Bearer '+auth}});
    }
    assert.equal((await send('/policy','invalid')).status,401);
    for (const [index,path] of ['/arrival','/policy','/competitor'].entries()) {
      const [res,msg] = await Promise.all([send(path,secret),receive().then(card=>{
        socket.send(JSON.stringify({type:'ack',id:card.id}));
        return card;
      })]);
      assert.equal(msg.type,'card');
      assert.equal(msg.index,index);
      assert.equal(res.status,200);
      const ack = await res.json();
      assert.equal(ack.ack,true);
      assert.equal(ack.index,index);
      console.log(path, 'ACK',ack.roundTripMs,'ms');
    }
  } finally { socket.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verify(process.argv[2],readFileSync(0,'utf8').trim());
}
