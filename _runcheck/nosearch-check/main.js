'use strict';
/* 移除「消息历史」关键词搜索后的回归验证：真实加载 127.0.0.1:8080，检查搜索已移除、其余功能不受影响 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const OUT = path.join(ROOT, '_runcheck', 'nosearch-check');
const DB = path.join(ROOT, '教师喊话系统-局域网版', 'server', 'data', 'db.json');
const BASE = 'http://127.0.0.1:8080';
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

app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-dev-shm-usage');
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

  async function setUser() {
    await wc.executeJavaScript('sessionStorage.setItem("tts_current_user", '
      + JSON.stringify(JSON.stringify(USERS.head)) + ')');
  }
  async function load(route) {
    await wc.loadURL(BASE + route);
    await sleep(500);
    await setUser();
    await wc.loadURL(BASE + route);
    await sleep(2200);
  }
  async function probe(label) {
    const info = await wc.executeJavaScript(`(function(){
      const pg=document.querySelector('.tbs-sel-pager'),tb=document.querySelector('.tbs-sel-toolbar');
      const cur=pg?pg.querySelector('[aria-current="page"]'):null;
      const size=pg?pg.querySelector('.tbs-sel-size select'):null;
      const jump=pg?pg.querySelector('.tbs-sel-jump'):null;
      return {
        搜索框:!!document.querySelector('input[placeholder*="搜索消息内容"]'),
        搜索文案:document.body.innerText.includes('搜索消息内容或教室名称'),
        状态筛选:!!document.querySelectorAll('.ip-select')[0],
        分组筛选:!!document.querySelectorAll('.ip-select')[1],
        日期输入:document.querySelectorAll('input[type="date"]').length,
        清除按钮:[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='清除'),
        消息行:document.querySelectorAll('section.ip-row').length,
        分页:!!pg,分页文本:pg?pg.innerText.replace(/\\s+/g,' ').trim():'',
        页码:cur?Number(cur.textContent):null,每页:size?Number(size.value):null,
        页信息:jump?jump.textContent.replace(/\\s+/g,' ').trim():'',
        工具条:tb?tb.innerText.replace(/\\s+/g,' ').trim():'(隐藏)',
        行复选框:document.querySelectorAll('.tbs-sel-rowcheck').length,
        全选:tb?(tb.querySelector('.tbs-sel-check input')||{}).checked:null,
        弹窗:!!document.querySelector('.tbs-sel-dialog'),
        样式注入:!!document.getElementById('tbs-list-selection-style'),
        标题:document.body.innerText.includes('消 息 历 史')
      };
    })()`);
    console.log('[PROBE] ' + label + ' ' + JSON.stringify(info));
    return info;
  }
  async function click(js) { await wc.executeJavaScript(js); await sleep(500); }
  async function shot(name) {
    await wc.executeJavaScript(`(function(){var s=document.getElementById('__shot_fix__');
      if(!s){s=document.createElement('style');s.id='__shot_fix__';document.head.appendChild(s);}
      s.textContent='.ip-reveal{opacity:1!important;transform:none!important;animation:none!important}'
        +'.ip-panel{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';})()`).catch(()=>{});
    await sleep(250);
    const buf = (await wc.capturePage()).toJPEG(78);
    fs.writeFileSync(path.join(OUT, name + '.jpg'), buf);
    console.log('[SHOT] ' + name + ' ' + buf.length + ' B');
  }

  try {
    await load('/teacher/history');
    const p0 = await probe('初始');

    // 选择功能：单条勾选 / 全选本页 / 删除确认 / 取消
    await click(`document.querySelector('section.ip-row .tbs-sel-rowcheck').click()`);
    const p1 = await probe('勾选单条');
    await click(`document.querySelector('.tbs-sel-toolbar .tbs-sel-check input').click()`);
    const p2 = await probe('全选本页');
    await click(`[...document.querySelectorAll('.tbs-sel-toolbar button')].find(b=>b.textContent.includes('批量删除')).click()`);
    const p3 = await probe('删除确认');
    await click(`[...document.querySelectorAll('.tbs-sel-dialog button')].find(b=>b.textContent.includes('取消')).click()`);
    const p4 = await probe('取消后');

    // 翻页
    await click(`document.querySelector('.tbs-sel-pager button[title="下一页"]').click()`);
    const p5 = await probe('下一页');
    await shot('history-1440');

    // 筛选功能：状态筛选选「已发送」，验证总数变化且回到第 1 页
    await load('/teacher/history');
    const f0 = await probe('筛选前');
    await click(`document.querySelectorAll('.ip-select')[0].click()`);
    const opt = await wc.executeJavaScript(`(function(){
      const o=[...document.querySelectorAll('[role="option"]')].find(x=>x.textContent.trim()==='待发送');
      if(o){o.click();return true;}return false;})()`);
    await sleep(800);
    const f1 = await probe('状态筛选后');
    await click(`document.querySelectorAll('.ip-select')[0].click()`);
    await wc.executeJavaScript(`(function(){const o=[...document.querySelectorAll('[role="option"]')]
      .find(x=>x.textContent.trim()==='全部状态');if(o)o.click();})()`);
    await sleep(700);
    const f2 = await probe('恢复全部状态');
    console.log('[RESULT] 状态筛选 ' + JSON.stringify({ 选项已点击: opt,
      总数变化: f0.分页文本 !== f1.分页文本, 回到首页: f1.页码 === 1, 分页仍在: f1.分页,
      可恢复全部: f2.分页文本 === f0.分页文本 }));

    // 时间范围筛选：设置起始日期，验证可用
    await load('/teacher/history');
    const t0 = await probe('时间筛选前');
    await click(`(function(){const i=document.querySelector('input[type="date"]');
      const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
      s.call(i,'2026-12-01');i.dispatchEvent(new Event('input',{bubbles:true}));
      i.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await sleep(700);
    const t1 = await probe('时间筛选后');
    console.log('[RESULT] 时间范围 ' + JSON.stringify({ 清除按钮出现: t1.清除按钮 === true,
      分页仍在: t1.分页, 页码为1: t1.页码 === 1 }));

    const tp = Number((p0.页信息.match(/\/ (\d+) 页/) || [])[1] || 1);
    console.log('[RESULT] 汇总 ' + JSON.stringify({
      搜索已移除: p0.搜索框 === false && p0.搜索文案 === false,
      筛选栏保留: p0.状态筛选 && p0.分组筛选 && p0.日期输入 === 2,
      展示正常: p0.消息行 > 0 && p0.分页 && p0.标题,
      勾选单条: p1.工具条.includes('已选 1'), 全选本页: p2.全选 === true,
      删除确认: p3.弹窗 === true, 取消无副作用: p4.弹窗 === false && p4.分页文本 === p0.分页文本,
      总页数: tp, 下一页: tp > 1 ? p5.页码 === 2 : p5.页码 === 1,
      样式注入: p0.样式注入, 页面JS错误: jsErrors,
    }));
  } catch (e) { console.log('[FATAL] ' + e.stack); }
  app.exit(0);
});
