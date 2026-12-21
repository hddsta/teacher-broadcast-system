'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const db = JSON.parse(fs.readFileSync(path.join(ROOT, '教师喊话系统-局域网版/server/data/db.json'), 'utf8'));
const r = db.users.find(u => u.role === 'head_teacher');
const U = { id:r.id, username:r.username, password:r.password_hash, displayName:r.display_name,
  role:r.role, managedGrade:r.managed_grade||'', permissions:r.permissions||[], school:r.school||'',
  schoolId:r.school_id||'', grade:r.grade||'', gradeId:r.grade_id||'', subject:r.subject||'',
  notes:r.notes||'', status:r.status||'active', disableReason:r.disable_reason||'',
  createdAt:r.created_at, lastLoginAt:r.last_login_at||'' };
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-gpu');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width:1440, height:900, show:false });
  await win.loadURL('http://127.0.0.1:8080/teacher/send');
  await win.webContents.executeJavaScript('sessionStorage.setItem("tts_current_user", ' + JSON.stringify(JSON.stringify(U)) + ')');
  await win.loadURL('http://127.0.0.1:8080/teacher/send');
  await new Promise(r => setTimeout(r, 3000));
  const info = await win.webContents.executeJavaScript(`(function(){
    var a=document.querySelector('.ip-app'), p=document.querySelector('.ip-panel'), g=document.querySelector('.ip-grid');
    var cs=e=>e?getComputedStyle(e):null;
    return { app:!!a, grid:!!g, panels:document.querySelectorAll('.ip-panel').length,
      gridStyle:cs(g)?{opacity:cs(g).opacity,display:cs(g).display,height:cs(g).height}:null,
      panelStyle:cs(p)?{opacity:cs(p).opacity,display:cs(p).display,height:cs(p).height,rect:p.getBoundingClientRect().toJSON()}:null,
      revealCount:document.querySelectorAll('.ip-reveal').length,
      revealOpacity:cs(document.querySelector('.ip-reveal'))?cs(document.querySelector('.ip-reveal')).opacity:null,
      textLen:document.body.innerText.length,
      text:document.body.innerText.slice(-400),
      scrollHeight:document.documentElement.scrollHeight, innerHeight:innerHeight,
      shotFix:!!document.getElementById('__shot_fix__') };
  })()`);
  console.log(JSON.stringify(info, null, 2));
  await win.webContents.executeJavaScript(`(function(){
    var s=document.createElement('style');
    s.textContent='.ip-panel{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:rgba(26,29,37,.96)!important}'
      + '.ip-reveal{opacity:1!important;transform:none!important;animation:none!important}';
    document.head.appendChild(s);
  })()`);
  await new Promise(r => setTimeout(r, 600));
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(ROOT, '功能文档', 'screenshots', '_diag.jpg'), img.toJPEG(74));
  console.log('[DIAG-SHOT] saved');
  app.exit(0);
});
