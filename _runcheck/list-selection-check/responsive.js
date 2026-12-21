'use strict';
/* 三模块多选/分页在 375 / 768 / 1440 三档下的布局与可见性检查 */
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
  async function load(route) {
    await wc.loadURL(BASE + route); await sleep(450);
    await wc.executeJavaScript('sessionStorage.setItem("tts_current_user", ' + JSON.stringify(JSON.stringify(U)) + ')');
    await wc.loadURL(BASE + route); await sleep(1800);
  }
  try {
    for (const [w, h] of [[375, 780], [768, 900], [1440, 900]]) {
      await win.setSize(w, h);
      for (const route of ['/teacher/send-file', '/teacher/homework', '/teacher/history']) {
        await load(route);
        const info = await wc.executeJavaScript(`(function(){
          const tb=document.querySelector('.tbs-sel-toolbar'),pg=document.querySelector('.tbs-sel-pager');
          const size=el=>{if(!el)return null;const q=el.getBoundingClientRect();return {w:Math.round(q.width),h:Math.round(q.height)}};
          return {overflowX:document.documentElement.scrollWidth-document.documentElement.clientWidth,
            toolbar:size(tb),pager:size(pg),
            toolbarVisible:!!tb&&tb.getBoundingClientRect().height>0,
            pagerVisible:!!pg&&pg.getBoundingClientRect().height>0};
        })()`);
        console.log('[RESP] ' + w + ' ' + route + ' ' + JSON.stringify(info));
      }
    }
  } catch (e) { console.log('[FATAL] ' + e.stack); }
  app.exit(0);
});
