'use strict';
/* 本地 10.180.4.9:8080 实时链路诊断：订阅 /lan-ws → 触发一次写 → 观察广播 → 清理测试记录 */
const WebSocket = require('F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/node_modules/ws');
const http = require('node:http');
const BASE = 'http://127.0.0.1:8080';
const H = { 'apikey': 'teacher-shout-local-anon-key', 'Authorization': 'Bearer teacher-shout-local-anon-key', 'Content-Type': 'application/json', 'Prefer': 'return=representation' };
function req(method, url, body) {
  return new Promise((resolve, reject) => {
    const r = http.request(BASE + url, { method, headers: H }, res => {
      let t = ''; res.on('data', d => t += d); res.on('end', () => resolve({ status: res.statusCode, body: t }));
    });
    r.on('error', reject); if (body) r.write(JSON.stringify(body)); r.end();
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ws = new WebSocket('ws://127.0.0.1:8080/lan-ws');
  const events = [];
  ws.on('message', raw => { const m = JSON.parse(raw.toString()); events.push(m); console.log('[WS] ' + JSON.stringify(m).slice(0, 260)); });
  await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });
  console.log('[WS] 已连接 /lan-ws');
  ws.send(JSON.stringify({ type: 'subscribe', tables: ['messages', 'announcements', 'remote_commands', 'timetable', 'file_transfers', 'homework'] }));
  await sleep(400);
  const row = {
    content: '【链路诊断测试·可删除】', type: 'text', priority: 'normal', status: 'sent',
    sender_id: 'diagnose', sender_name: '诊断', classroom_ids: ['mxmlkoih9faatbop1u'], classroom_names: ['1111'],
    sent_at: new Date().toISOString(),
  };
  const post = await req('POST', '/rest/v1/messages', row);
  console.log('[POST] status=' + post.status + ' ' + post.body.slice(0, 200));
  let id = ''; try { const a = JSON.parse(post.body); id = Array.isArray(a) ? a[0].id : a.id; } catch (_) {}
  await sleep(700);
  const got = events.find(e => e.type === 'change' && e.table === 'messages' && e.new && e.new.id === id);
  console.log('[结论] 收到 INSERT 广播: ' + (got ? '是（实时通道正常）' : '否（广播未到达）'));
  if (id) { const del = await req('DELETE', '/rest/v1/messages?id=eq.' + encodeURIComponent(id)); console.log('[清理] DELETE status=' + del.status); }
  else console.log('[清理] 未取得 id，请手动检查 db.json');
  await sleep(300); ws.close();
  process.exit(0);
})().catch(e => { console.log('[FATAL] ' + e.stack); process.exit(1); });
