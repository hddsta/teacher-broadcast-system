'use strict';
/* 三模块「多选删除 + 分页」真实运行验证：Electron 加载 127.0.0.1:8080，操作 DOM 并读取计算状态 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const OUT = path.join(ROOT, '_runcheck', 'list-selection-check');
const DB = path.join(ROOT, '教师喊话系统-局域网版', 'server', 'data', 'db.json');
const BASE = 'http://127.0.0.1:8080';
const H = { apikey: 'teacher-shout-local-anon-key', Authorization: 'Bearer teacher-shout-local-anon-key',
  'Content-Type': 'application/json', Prefer: 'return=representation' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
function toUser(r) {
  return { id: r.id, username: r.username, password: r.password_hash,
    displayName: r.display_name, role: r.role, managedGrade: r.managed_grade || '',
    permissions: r.permissions || [], school: r.school || '', schoolId: r.school_id || '',
    grade: r.grade || '', gradeId: r.grade_id || '', subject: r.subject || '',
    notes: r.notes || '', status: r.status || 'active', disableReason: r.disable_reason || '',
    createdAt: r.created_at, lastLoginAt: r.last_login_at || '' };
}
const USERS = { head: toUser(db.users.find(u => u.role === 'head_teacher')) };

function rest(method, url, body) {
  return new Promise((resolve, reject) => {
    const r = http.request(BASE + url, { method, headers: H }, res => {
      let t = ''; res.on('data', d => t += d); res.on('end', () => resolve({ status: res.statusCode, body: t }));
    });
    r.on('error', reject); if (body) r.write(JSON.stringify(body)); r.end();
  });
}

app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1440, height: 900, show: true, x: -3200, y: -3200,
    backgroundColor: '#ffffff', webPreferences: { backgroundThrottling: false } });
  const wc = win.webContents;
  let jsErrors = 0;
  wc.on('console-message', (_e, lvl, msg) => {
    if (lvl === 3) { jsErrors++; console.log('[JS-ERROR] ' + msg.slice(0, 220)); }
  });

  async function setUser(who) {
    await wc.executeJavaScript('sessionStorage.setItem("tts_current_user", '
      + JSON.stringify(JSON.stringify(USERS[who])) + ')');
  }
  async function load(route, who = 'head') {
    await wc.loadURL(BASE + route);          // 先建立 origin
    await sleep(500);
    await setUser(who);
    await wc.loadURL(BASE + route);
    await sleep(2200);
  }
  async function probe(label) {
    const info = await wc.executeJavaScript(`(function(){
      const tb=document.querySelector('.tbs-sel-toolbar'),pg=document.querySelector('.tbs-sel-pager');
      if(!pg) return {err:'缺少分页', text:document.body.innerText.slice(0,100)};
      const all=tb?tb.querySelector('.tbs-sel-check input'):null;
      const del=tb?[...tb.querySelectorAll('button')].find(b=>b.textContent.includes('批量删除')):null;
      const cur=pg.querySelector('[aria-current="page"]');
      const size=pg.querySelector('.tbs-sel-size select');
      const jump=pg.querySelector('.tbs-sel-jump');
      return {toolbar:tb?tb.innerText.replace(/\\s+/g,' ').trim():'(空结果时隐藏)',pager:pg.innerText.replace(/\\s+/g,' ').trim(),
        page:cur?Number(cur.textContent):null,pageSize:size?Number(size.value):null,
        pagesText:jump?jump.textContent.replace(/\\s+/g,' ').trim():'',
        rowChecks:document.querySelectorAll('.tbs-sel-rowcheck').length,
        allChecked:all?all.checked:null,allIndet:all?all.indeterminate:null,
        delDisabled:del?del.disabled:null,style:!!document.getElementById('tbs-list-selection-style'),
        dialog:!!document.querySelector('.tbs-sel-dialog')};
    })()`);
    console.log('[PROBE] ' + label + ' ' + JSON.stringify(info));
    return info;
  }
  async function click(js) { await wc.executeJavaScript(js); await sleep(450); }
  async function shot(name) {
    await wc.executeJavaScript(`(function(){var s=document.getElementById('__shot_fix__');
      if(!s){s=document.createElement('style');s.id='__shot_fix__';document.head.appendChild(s);}
      s.textContent='.ip-reveal,.hw-reveal,.fb-reveal{opacity:1!important;transform:none!important;animation:none!important}'
        +'*[class*="animate-"]{animation:none!important}'
        +'.ip-panel,.hw-panel{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';})()`).catch(()=>{});
    await sleep(250);
    const buf = (await wc.capturePage()).toJPEG(78);
    fs.writeFileSync(path.join(OUT, name + '.jpg'), buf);
    console.log('[SHOT] ' + name + ' ' + buf.length + ' B');
  }

  try {
    const cases = [
      { name: 'sendfile', route: '/teacher/send-file', row: 'table.fb-history tbody tr' },
      { name: 'homework', route: '/teacher/homework', row: '.hw-list .hw-card' },
      { name: 'history', route: '/teacher/history', row: 'section.ip-row' },
    ];

    for (const c of cases) {
      await load(c.route);
      const p0 = await probe(c.name + ' 初始');
      if (p0.err) continue;
      // 单条勾选
      await click(`document.querySelector('${c.row} .tbs-sel-rowcheck').click()`);
      const p1 = await probe(c.name + ' 勾选单条');
      // 全选当前页
      await click(`document.querySelector('.tbs-sel-toolbar .tbs-sel-check input').click()`);
      const p2 = await probe(c.name + ' 全选本页');
      // 删除确认出现后取消（不改动真实数据）
      await click(`[...document.querySelectorAll('.tbs-sel-toolbar button')].find(b=>b.textContent.includes('批量删除')).click()`);
      const p3 = await probe(c.name + ' 删除确认');
      await click(`[...document.querySelectorAll('.tbs-sel-dialog button')].find(b=>b.textContent.includes('取消')).click()`);
      const p4 = await probe(c.name + ' 取消后');
      // 翻页
      await click(`document.querySelector('.tbs-sel-pager button[title="下一页"]').click()`);
      const p5 = await probe(c.name + ' 下一页');
      await shot(c.name + '-1440');
      const tp = Number((p0.pagesText.match(/\/ (\d+) 页/) || [])[1] || 1);
      console.log('[RESULT] ' + c.name + ' ' + JSON.stringify({
        勾选单条: p1.toolbar.includes('已选 1'), 全选本页: p2.allChecked === true,
        确认框: p3.dialog === true, 取消无副作用: p4.dialog === false && p4.pager === p0.pager,
        总页数: tp, 下一页: tp > 1 ? (p5.page === 2) : (p5.page === 1), 样式注入: p0.style === true,
      }));
    }

    // 原有查询/筛选仍可用（消息历史搜索 → 总数变化且回到第 1 页）
    await load('/teacher/history');
    const f0 = await probe('history 筛选前');
    await click(`(function(){const i=document.querySelector('input.ip-input[placeholder*="搜索消息内容"]');
      if(!i)return;const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
      s.call(i,'测试');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await sleep(700);
    const f1 = await probe('history 搜索后');
    console.log('[RESULT] 筛选功能 ' + JSON.stringify({ 总数变化: f0.pager !== f1.pager, 回到首页: f1.page === 1,
      工具条仍在: !f1.err }));

    // 真实删除验证：造 3 条临时作业，仅删除它们
    const ids = [];
    for (let i = 0; i < 3; i++) {
      const r = { id: 'tbstest_' + Date.now() + '_' + i, subject: '测试',
        teacher_id: USERS.head.id, teacher_name: '测试',
        content: '__TBS_TEST__ 多选删除验证 ' + i, classroom_ids: [], classroom_names: [],
        receive_date: '2020-01-01', status: 'cancelled', created_at: new Date().toISOString() };
      const resp = await rest('POST', '/rest/v1/homework', r);
      console.log('[SEED] ' + r.id + ' status=' + resp.status);
      if (resp.status < 300) ids.push(r.id);
    }
    await load('/teacher/homework');
    const d0 = await probe('homework 造数据后');
    await click(`document.querySelector('.tbs-sel-pager button[title="末页"]').click()`);
    const d1 = await probe('homework 末页');
    const picked = await wc.executeJavaScript(`(function(){
      const cards=[...document.querySelectorAll('.hw-list .hw-card')];
      const hits=cards.filter(c=>c.innerText.includes('__TBS_TEST__'));
      hits.forEach(c=>{const b=c.querySelector('.tbs-sel-rowcheck');if(b)b.click();});
      return hits.map(c=>c.innerText.replace(/\\s+/g,' ').slice(0,70));
    })()`);
    console.log('[DELETE] 选中测试卡片 ' + JSON.stringify(picked));
    await sleep(400);
    const d2 = await probe('homework 选中待删');
    await click(`[...document.querySelectorAll('.tbs-sel-toolbar button')].find(b=>b.textContent.includes('批量删除')).click()`);
    const d3 = await probe('homework 删除确认');
    await click(`[...document.querySelectorAll('.tbs-sel-dialog button')].find(b=>b.textContent.includes('确认删除')).click()`);
    await sleep(1400);
    const d4 = await probe('homework 删除后');
    await shot('homework-after-delete');
    const leftover = await wc.executeJavaScript(`document.body.innerText.includes('__TBS_TEST__')`);
    console.log('[RESULT] 真实删除 ' + JSON.stringify({
      确认框: d3.dialog === true, 选中数正确: d2.toolbar.includes('已选 ' + picked.length),
      总数回落: d0.pager !== d4.pager, 选择已清空: d4.toolbar.includes('已选 0'),
      页码合法: d4.page <= Number((d4.pagesText.match(/\/ (\d+) 页/) || [])[1] || 1),
      无测试残留: leftover === false,
    }));

    // 兜底清理：确认服务端无测试记录残留
    await sleep(900);
    const after = JSON.parse(fs.readFileSync(DB, 'utf8'));
    const remain = after.homework.filter(h => String(h.content || '').includes('__TBS_TEST__'));
    console.log('[CLEANUP] db.json 残留测试记录 ' + remain.length + ' 条');
    for (const h of remain) {
      const r = await rest('DELETE', '/rest/v1/homework?id=eq.' + encodeURIComponent(h.id));
      console.log('[CLEANUP] 清理 ' + h.id + ' status=' + r.status);
    }
    console.log('[RESULT] 页面 JS 错误数 ' + jsErrors);
  } catch (e) { console.log('[FATAL] ' + e.stack); }
  app.exit(0);
});
