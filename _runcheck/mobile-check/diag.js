'use strict';
/* 手机端现状诊断：真实加载 127.0.0.1:8080，375x812 视口，按角色截图并量测溢出/入口 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const OUT = path.join(ROOT, '_runcheck', 'mobile-check');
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
const USERS = {
  head: toUser(db.users.find(u => u.role === 'head_teacher')),
  grade: toUser(db.users.find(u => u.role === 'grade_leader')),
  teacher: toUser(db.users.find(u => u.role === 'teacher')),
};

app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 375, height: 812, show: true, x: -3200, y: -3200,
    backgroundColor: '#ffffff', webPreferences: { backgroundThrottling: false } });
  const wc = win.webContents;

  async function load(role, route, name) {
    await wc.loadURL(BASE + route);
    await sleep(400);
    await wc.executeJavaScript('sessionStorage.setItem("tts_current_user", '
      + JSON.stringify(JSON.stringify(USERS[role])) + ')');
    await wc.loadURL(BASE + route);
    await sleep(2200);
    const info = await wc.executeJavaScript(`(function(){
      const h=document.querySelector('header');
      const links=[...document.querySelectorAll('a')].filter(a=>a.offsetParent!==null)
        .map(a=>a.textContent.replace(/\\s+/g,' ').trim()).filter(Boolean);
      return {
        视口宽:window.innerWidth, 页面滚宽:document.documentElement.scrollWidth,
        横向溢出:document.documentElement.scrollWidth-window.innerWidth,
        顶栏高:h?Math.round(h.getBoundingClientRect().height):null,
        可见链接:links, 有底部Tab:!!document.querySelector('.tbs-mobile-tabbar'),
        标题:document.body.innerText.slice(0,80).replace(/\\s+/g,' ')
      };
    })()`);
    console.log('[DIAG] ' + name + ' ' + JSON.stringify(info));
    const img = await wc.capturePage();
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
  }

  try {
    await load('head', '/teacher/send', '01-head-send-before');
    await load('head', '/teacher/homework', '02-head-homework-before');
    await load('grade', '/teacher/send', '03-grade-send-before');
    await load('teacher', '/teacher/send', '04-teacher-send-before');
    await load('head', '/profile', '05-head-profile-before');
  } catch (e) { console.log('[FATAL] ' + e.stack); }
  app.exit(0);
});
