import http from 'node:http'; import fs from 'node:fs'; import { open, APP } from './db.mjs';
const { key, rpc } = await open();
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', jpg: 'image/jpeg', webp: 'image/webp' };
// 公開時と同じ安全設定（_headers）をつけて配る
const csp = fs.readFileSync(APP + 'web/_headers', 'utf8').match(/Content-Security-Policy: (.*)/)[1];
http.createServer(async (q, s) => {
  const send = (c, t, b) => { s.writeHead(c, { 'Content-Type': t + '; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': csp }); s.end(b); };
  if (q.url === '/key') return send(200, 'text/plain', key);
  if (q.method === 'POST') {
    let b = ''; for await (const c of q) b += c;
    try { return send(200, 'application/json', JSON.stringify(await rpc(q.url.split('/').pop(), JSON.parse(b)))); }
    catch (e) { return send(e.code === 'PT401' ? 401 : 400, 'application/json', JSON.stringify({ code: e.code, message: e.message })); }
  }
  const f = q.url === '/' ? 'index.html' : q.url.slice(1);
  if (f === 'config.js') return send(200, T.js, "const ONLINE={url:location.origin,key:'sb_publishable_test'};");
  if (!/^(\w+\.(js|css|html)|img\/[\w-]+\.(jpg|webp))$/.test(f) || !fs.existsSync(APP + 'web/' + f)) return send(404, 'text/plain', '');
  send(200, T[f.split('.').pop()], fs.readFileSync(APP + 'web/' + f));
}).listen(8772, '127.0.0.1', () => console.log(`http://localhost:8772/#join=${key}`));
