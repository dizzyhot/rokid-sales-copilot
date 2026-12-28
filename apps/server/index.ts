import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const html = readFileSync(new URL('../simulator/index.html', import.meta.url));
const scenes = ['/arrival', '/policy', '/competitor'];

export function start(port: number = 8787) {
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
      return res.end(html);
    }
    const index = scenes.indexOf(req.url ?? '');
    if (index < 0 || req.method !== 'POST') return res.writeHead(404).end();
    // Only the same-origin control panel or a local CLI should send commands.
    const address = server.address();
    if (!address || typeof address === 'string' || req.headers['x-demo'] !== '1' ||
        (req.headers.origin && req.headers.origin !== 'http://127.0.0.1:' + address.port)) {
      return res.writeHead(403).end();
    }
    let sent = 0;
    for (const socket of hub.clients) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      socket.send(JSON.stringify({ type: 'card', index }));
      sent++;
    }
    res.writeHead(200, {'Content-Type':'application/json'});
    res.end(JSON.stringify({index, sent}));
  });
  const hub = new WebSocketServer({server, path: '/events', maxPayload: 1024});
  hub.on('connection', socket => socket.on('error', () => socket.terminate()));
  server.listen(port, '127.0.0.1');
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().once('listening', () => console.log('控制台 http://127.0.0.1:8787'));
}
