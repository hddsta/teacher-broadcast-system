'use strict';
/* 诊断：消息历史页输入搜索词后内容区为空的原因 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const DB = ROOT + '/教师喊话系统-局域网版/server/data/db.json';
const BASE = 'http://127.0.0.1:8080';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
function toUser(r) { return { id: r.id, username: r.username, password: r.password_hash,
  displayName: r.display_name, role: r.role, managedGrade: r.managed_grade || '',
  permissions: r.permissions || [], school: r.school || '', schoolId: r.school_id || '',
  grade: r.grade || '', gradeId: r.grade_id || '', subject: r.subject || '',
  notes: r.notes || '', status: r.status || 'active', disableReason: r.disable_reason || '',
  createdAt: r.created_at, lastLoginAt: r.last_login_at || '' }; }
const U = toUser(db.users.find(u => u.role === 'head_teacher'));
app.commandLine.appendSwitch('no-proxy-server');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1440, height: 900, show: true, x: -3200, y: -3200,
    webPreferences: { backgroundThrottling: false } });
  const wc = win.webContents;
  wc.on('console-message', (e, lvl, msg) => console.log('[CONSOLE] ' + lvl + ' ' + msg.slice(0, 400)));
  wc.on('render-process-gone', () => console.log('[GONE] renderer'));
  await wc.loadURL(BASE + '/teacher/history');
  await sleep(600);
  await wc.executeJavaScript('sessionStorage.setItem("tts_current_user", ' + JSON.stringify(JSON.stringify(U)) + ')');
  await wc.loadURL(BASE + '/teacher/history');
  await sleep(2500);
  async function snap(label) {
    const s = await wc.executeJavaScript(`(function(){
      return {text:document.body.innerText.replace(/\\s+/g,' ').slice(0,500),
        pager:!!document.querySelector('.tbs-sel-pager'),
        toolbar:!!document.querySelector('.tbs-sel-toolbar'),
        shell:!!document.querySelector('.ip-app'),
        searchValue:(document.querySelector('input.ip-input[placeholder*="搜索消息内容"]')||{}).value||null,
        panels:document.querySelectorAll('.ip-panel').length};
    })()`);
    console.log('[SNAP] ' + label + ' ' + JSON.stringify(s));
  }
  await snap('before');
  await wc.executeJavaScript(`(function(){const i=document.querySelector('input.ip-input[placeholder*="搜索消息内容"]');
    if(!i)return;const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    s.call(i,'测试');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await sleep(1200);
  await snap('after-input');
  // 对照：直接改筛选下拉（状态筛选）看是否也崩
  await win.webContents.executeJavaScript(`(function(){const b=document.querySelector('[aria-label="跳转到指定页"]');return !!b})()`);
  app.exit(0);
});
