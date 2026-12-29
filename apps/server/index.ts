import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const panel = readFileSync(new URL('../simulator/index.html', import.meta.url));
const routes = ['/arrival', '/policy', '/competitor'];
const token = (size: number) => randomBytes(size).toString('hex');

export function start(port = 8787, secret = process.env.CONTROL_TOKEN ?? '', host = '127.0.0.1') {
  if (!/^[a-f0-9]{64}$/.test(secret)) throw Error('CONTROL_TOKEN must be 32 random bytes encoded as lowercase hex');
  const devices = new Map<string, WebSocket>();
  const waiting = new Map<string, () => void>();
  let reset = 0, commands = 0, connections = 0;
  function limit(kind: 'command' | 'connect') {
    if (Date.now() >= reset) {
      commands = connections = 0;
      reset = Date.now() + 10000;
    }
    return kind === 'command' ? ++commands > 40 : ++connections > 40;
  }
  const server = createServer({maxHeaderSize:8192}, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    function reply(code: number, data: object = {}) {
      res.writeHead(code, {'Content-Type':'application/json'});
      res.end(JSON.stringify(data));
    }
    if (req.method === 'GET' && req.url === '/health') return reply(200, {ok:true, service:'rokid-sales-copilot'});
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
      return res.end(panel);
    }
    const index = routes.indexOf(req.url ?? '');
    if (index < 0 || req.method !== 'POST') return reply(404);
    const expected = Buffer.from('Bearer ' + secret);
    const auth = Buffer.from(req.headers.authorization || '');
    if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) return reply(401);
    if (limit('command')) return reply(429);
    const code = req.headers['x-device'];
    if (typeof code !== 'string') return reply(409);
    const client = devices.get(code);
    if (!client || client.readyState !== WebSocket.OPEN) return reply(409);
    const id = token(12);
    const started = performance.now();
    const timer = setTimeout(() => {
      waiting.delete(code + id);
      reply(504,{index,ack:false});
    }, 3500);
    waiting.set(code + id, () => {
      clearTimeout(timer);
      waiting.delete(code + id);
      reply(200,{index,ack:true,roundTripMs:Math.round(performance.now()-started)});
    });
    client.send(JSON.stringify({ type:'card', id, index }));
  });
  const hub = new WebSocketServer({noServer:true, maxPayload:512, perMessageDeflate:false});
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/ws' || hub.clients.size >= 32 || limit('connect')) {
      socket.destroy();
      return;
    }
    hub.handleUpgrade(req, socket, head, client => {
      let code = token(4);
      while (devices.has(code)) code = token(4);
      devices.set(code,client);
      let alive = true;
      const heartbeat = setInterval(() => {
        if (!alive) return client.terminate();
        alive = false;
        client.ping();
      }, 25000);
      const expire = setTimeout(() => client.terminate(), 30*60*1000);
      client.on('pong', () => { alive = true; });
      client.on('close', () => {
        clearInterval(heartbeat);
        clearTimeout(expire);
        devices.delete(code);
      });
      client.on('error', () => client.terminate());
      client.on('message', (raw,binary) => {
        try {
          if (binary) return client.terminate();
          const msg = JSON.parse(raw.toString());
          if (msg.type !== 'ack' || typeof msg.id !== 'string') return client.terminate();
          waiting.get(code + msg.id)?.();
        } catch { client.terminate(); }
      });
      client.send(JSON.stringify({type:'pair',code}));
    });
  });
  server.listen(port,host);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start(8787, process.env.CONTROL_TOKEN, process.env.IN_CONTAINER === 'yes' ? '0.0.0.0' : '127.0.0.1')
    .once('listening', () => console.log('Sales Copilot listening on 8787'));
}
