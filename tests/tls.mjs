import {test} from 'node:test';
import {execFileSync,spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createServer} from 'node:tls';
import {connect} from 'node:net';
import {start} from '../apps/server/index.ts';
import assert from 'node:assert/strict';

test('HTTPS/WSS smoke client through a local TLS terminator',{timeout:20000},async t=>{
  const dir=mkdtempSync(join(tmpdir(),'rokid-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const crt=join(dir,'cert.pem'), key=join(dir,'key.pem');
  const config=join(dir,'test.cnf');
  writeFileSync(config,'[req]\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\n[ext]\nsubjectAltName=IP:127.0.0.1\n');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-keyout',key,'-out',crt,'-subj','/CN=localhost','-config',config],{stdio:'pipe'});
  const secret=randomBytes(32).toString('hex');
  const backend=start(0,secret);
  await once(backend,'listening');
  const proxy=createServer({cert:readFileSync(crt),key:readFileSync(key)},client=>{
    const upstream=connect(backend.address().port,'127.0.0.1');
    client.on('error',()=>upstream.destroy());
    upstream.on('error',()=>client.destroy());
    client.pipe(upstream).pipe(client);
  });
  t.after(()=>{proxy.close();backend.close();});
  proxy.listen(0,'127.0.0.1');
  await once(proxy,'listening');
  const child=spawn(process.execPath,['scripts/smoke.mjs','https://127.0.0.1:'+proxy.address().port],{
    env:{...process.env,NODE_EXTRA_CA_CERTS:crt},stdio:['pipe','inherit','inherit']
  });
  child.stdin.end(secret);
  const [code]=await once(child,'exit');
  assert.equal(code,0);
});
