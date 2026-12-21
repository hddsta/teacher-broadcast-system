'use strict';
/* 顶栏统一修复验证：真实 Electron 加载运行中的服务端，读取计算样式 + 三档响应式 + 功能自检 + 截图 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const OUT = path.join(ROOT, '_runcheck', 'topbar-check');
const BASE = 'http://127.0.0.1:8080';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const db = JSON.parse(fs.readFileSync(path.join(ROOT, '教师喊话系统-局域网版/server/data/db.json'), 'utf8'));
function toUser(r) {
  return {
    id: r.id, username: r.username, password: r.password_hash,
    displayName: r.display_name, role: r.role, managedGrade: r.managed_grade || '',
    permissions: r.permissions || [], school: r.school || '', schoolId: r.school_id || '',
    grade: r.grade || '', gradeId: r.grade_id || '', subject: r.subject || '',
    notes: r.notes || '', status: r.status || 'active', disableReason: r.disable_reason || '',
    createdAt: r.created_at, lastLoginAt: r.last_login_at || '',
  };
}
const USERS = {
  admin: toUser(db.users.find(u => u.role === 'admin')),
  head: toUser(db.users.find(u => u.role === 'head_teacher')),
};

app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1440, height: 900, show: true, x: -3200, y: -3200,
    backgroundColor: '#ffffff', webPreferences: { backgroundThrottling: false } });

  async function setUser(who) {
    if (!who) { await win.webContents.executeJavaScript('sessionStorage.clear()'); return; }
    await win.webContents.executeJavaScript('sessionStorage.setItem("tts_current_user", '
      + JSON.stringify(JSON.stringify(USERS[who])) + ')');
  }
  async function load(route, who) {
    // 必须先建立 origin，about:blank 上调用 executeJavaScript / sessionStorage 会卡住
    await win.loadURL(BASE + route);
    await sleep(600);
    await setUser(who);
    await win.loadURL(BASE + route);
    await sleep(2400);
  }
  async function probe(label) {
    const info = await win.webContents.executeJavaScript(`(function(){
      const h=document.querySelector('header.tbs-topbar');
      if(!h) return {err:'未找到 header.tbs-topbar', html:document.body.innerText.slice(0,80)};
      const cs=getComputedStyle(h), r=h.getBoundingClientRect();
      const t=h.querySelector('h1')||h.querySelector('.tbs-bar-title');
      const px=el=>{if(!el)return null;const c=getComputedStyle(el),q=el.getBoundingClientRect();
        return {bg:c.backgroundColor,border:c.borderColor,radius:c.borderRadius,color:c.color,
                h:Math.round(q.height),w:Math.round(q.width)}};
      return {
        bar:{bg:cs.backgroundColor,hasGradient:cs.backgroundImage.includes('gradient'),
             border:cs.borderBottomColor,shadow:cs.boxShadow,h:Math.round(r.height),
             color:cs.color,gap:cs.gap,padding:cs.padding},
        title:t?t.innerText.trim():'', titleColor:t?getComputedStyle(t).color:'',
        status:px(h.querySelector('.tbs-status')), icon:px(h.querySelector('.tbs-icon-btn')),
        kids:[...h.children].map(e=>({tag:e.tagName,cls:(e.className||'').toString().slice(0,60),
          w:Math.round(e.getBoundingClientRect().width)})),
        overflowX:document.documentElement.scrollWidth-document.documentElement.clientWidth,
        links:[...h.querySelectorAll('a')].map(a=>a.getAttribute('href')),
      };
    })()`);
    console.log('[PROBE] ' + label + ' ' + JSON.stringify(info));
    return info;
  }
  async function shot(name) {
    await win.webContents.executeJavaScript(`(function(){
      var s=document.getElementById('__shot_fix__');if(!s){s=document.createElement('style');s.id='__shot_fix__';document.head.appendChild(s);}
      s.textContent='.ip-reveal{opacity:1!important;transform:none!important;animation:none!important}'
        +'*[class*="animate-"]{animation:none!important}'
        +'.ip-panel{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:rgba(26,29,37,.96)!important}';
    })()`).catch(()=>{});
    await sleep(300);
    const buf = (await win.webContents.capturePage()).toJPEG(80);
    fs.writeFileSync(path.join(OUT, name + '.jpg'), buf);
    console.log('[SHOT] ' + name + ' ' + buf.length + ' B');
  }

  try {
    // 三种顶栏都覆盖：教师端(工业风主区) / 管理员端(浅色主区) / 独立声明页
    const cases = [
      ['teacher', '/teacher/send', 'head', '教师端发送消息'],
      ['admin', '/admin/stats', 'admin', '管理员统计'],
      ['terms', '/terms', null, '用户使用声明'],
    ];
    for (const [name, route, who, label] of cases) {
      await load(route, who);
      await probe(label + ' @1440');
      await shot(name + '-1440');
    }
    // 响应式：教师端三档，检查顶栏高度/无横向溢出/右上角控件仍可见
    for (const [w, h] of [[768, 900], [375, 780]]) {
      await win.setSize(w, h);
      await load('/teacher/send', 'head');
      await probe('教师端 @' + w);
      await shot('teacher-' + w);
    }
    // 375 下移动端菜单功能自检
    const menu = await win.webContents.executeJavaScript(`(function(){
      const b=document.querySelector('header.tbs-topbar .tbs-ghost');
      if(!b) return {err:'移动端菜单按钮缺失'};
      b.click();
      return {clicked:true, visible:getComputedStyle(b).display};
    })()`);
    await sleep(700);
    const sheet = await win.webContents.executeJavaScript(`(function(){
      const d=document.querySelector('[role="dialog"]');
      return {sheetOpen:!!d, sheetText:d?d.innerText.slice(0,60):''};
    })()`);
    console.log('[FUNC] 移动端菜单 ' + JSON.stringify({ ...menu, ...sheet }));
    await shot('teacher-375-menu');
  } catch (e) { console.log('[FATAL] ' + e.stack); }
  app.exit(0);
});
