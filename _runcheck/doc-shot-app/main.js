'use strict';
/* 功能介绍文档：按真实角色逐页截图（班主任 / 级长 / 管理员），Electron 内置 capturePage */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const OUT = path.join(ROOT, '功能文档', 'screenshots');
const BASE = 'http://127.0.0.1:8080';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

// 前端 sessionStorage 登录态（与 src/contexts/AuthContext.tsx + rowToUser 一致）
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
  grade: toUser(db.users.find(u => u.role === 'grade_leader')),
  teacher: toUser(db.users.find(u => u.role === 'teacher')),
};

// 从授权文件动态读取敏感标识，供截图脱敏（不修改授权文件本身）
const SENSITIVE = [
  ['怀集县第一中学', '示例中学'],
];
try {
  const lic = JSON.parse(fs.readFileSync(path.join(ROOT, '教师喊话系统-局域网版/server/data/license.json'), 'utf8'));
  const pay = JSON.parse(Buffer.from(lic.payload, 'base64').toString('utf8'));
  if (pay.machineId) SENSITIVE.push([pay.machineId, 'A1B2C3D4-0000-0000-0000-000000000000']);
  if (pay.licenseId) SENSITIVE.push([pay.licenseId, 'L-00000000-000000']);
  if (pay.schoolName) SENSITIVE.push([pay.schoolName, '示例中学']);
} catch (e) { /* 授权文件缺失时仅脱敏校名 */ }

// [文件名, 路由, 身份]  身份：admin 管理员 / head 班主任 / grade 年级级长 / teacher 科任
const SHOTS = [
  ['01-login', '/', null],
  ['02-admin-stats', '/admin/stats', 'admin'],
  ['03-admin-users', '/admin/users', 'admin'],
  ['04-admin-schools', '/admin/schools', 'admin'],
  ['05-admin-classrooms', '/admin/classrooms', 'admin'],
  ['06-admin-messages', '/admin/messages', 'admin'],
  ['07-admin-file-transfers', '/admin/file-transfers', 'admin'],
  ['08-admin-permissions', '/admin/permissions', 'admin'],
  ['09-admin-licenses', '/admin/licenses', 'admin'],
  ['10-admin-announcements', '/admin/announcements', 'admin'],
  ['11-admin-config', '/admin/config', 'admin'],
  ['12-admin-download-client', '/admin/download-client', 'admin'],
  ['13-admin-logs', '/admin/logs', 'admin'],
  ['14-head-send', '/teacher/send', 'head'],
  ['15-head-send-file', '/teacher/send-file', 'head'],
  ['16-head-homework', '/teacher/homework', 'head'],
  ['17-head-timetable', '/teacher/timetable', 'head'],
  ['18-head-classrooms', '/teacher/classrooms', 'head'],
  ['19-head-monitor', '/teacher/monitor', 'head'],
  ['20-head-history', '/teacher/history', 'head'],
  ['21-grade-reading-rules', '/teacher/reading-rules', 'grade'],
  ['22-grade-reading-dashboard', '/teacher/reading-dashboard', 'grade'],
];

app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

app.whenReady().then(async () => {
  // 屏幕外可见窗口：无 GPU 合成时 show:false 会丢失 backdrop-filter 图层
  const win = new BrowserWindow({ width: 1440, height: 900, show: true, x: -3200, y: -3200,
    frame: false,
    backgroundColor: '#ffffff', webPreferences: { backgroundThrottling: false } });

  async function setUser(who) {
    if (!who) return;
    await win.webContents.executeJavaScript('sessionStorage.setItem("tts_current_user", '
      + JSON.stringify(JSON.stringify(USERS[who])) + ')');
  }
  // 截图脱敏：仅替换 DOM 上显示的真实校名/机器码/授权编号，不改数据库/授权文件/服务端
  async function scrubSchoolName() {
    const rules = JSON.stringify(SENSITIVE);
    await win.webContents.executeJavaScript(`(function(){
      var RULES=${rules};
      function rep(s){if(typeof s!=='string')return s;for(var i=0;i<RULES.length;i++){if(RULES[i][0])s=s.split(RULES[i][0]).join(RULES[i][1]);}return s;}
      try{
        var w=document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false), n;
        while(n=w.nextNode()){ if(n.nodeValue) n.nodeValue=rep(n.nodeValue); }
      }catch(e){}
      try{
        document.querySelectorAll('input,textarea').forEach(function(el){
          if(el.value) el.value=rep(el.value);
          if(el.placeholder) el.placeholder=rep(el.placeholder);
        });
      }catch(e){}
      try{
        document.querySelectorAll('[title],[alt],[aria-label]').forEach(function(el){
          ['title','alt','aria-label'].forEach(function(a){
            var v=el.getAttribute(a); if(v) el.setAttribute(a, rep(v));
          });
        });
      }catch(e){}
      return true;
    })()`).catch(() => {});
  }
  async function shot(name, who) {
    // 隐藏窗口会节流 CSS 动画，强制显示入场动画元素后再截图
    await win.webContents.executeJavaScript(`(function(){
      var s=document.getElementById('__shot_fix__');if(!s){s=document.createElement('style');s.id='__shot_fix__';document.head.appendChild(s);}
      s.textContent='.ip-reveal{opacity:1!important;transform:none!important;animation:none!important}'
        + '*[class*="animate-"]{animation:none!important}'
        + '.ip-panel{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:rgba(26,29,37,.96)!important}'
        + '.ip-app{backdrop-filter:none!important}';
    })()`).catch(() => {});
    await sleep(300);
    // 脱敏：截图前替换校名，截完页面即被下一页 loadURL 覆盖，不影响任何数据
    await scrubSchoolName();
    await sleep(60);
    await scrubSchoolName();
    const img = await win.webContents.capturePage();
    const buf = img.toJPEG(74);
    fs.writeFileSync(path.join(OUT, name + '.jpg'), buf);
    const txt = await win.webContents.executeJavaScript('document.body.innerText.slice(0,160).replace(/\\s+/g," ")')
      .catch(() => '');
    console.log('[SHOT] ' + name + ' [' + (who || '未登录') + '] ' + buf.length + ' B | ' + txt);
  }

  try {
    let current = null;
    for (const [name, route, who] of SHOTS) {
      if (who && who !== current) { await setUser(who); current = who; }
      try { await win.loadURL(BASE + route); }
      catch (e) { console.log('[LOAD-FAIL] ' + name + ' ' + e.message); continue; }
      await sleep(who ? 2500 : 3200);
      await shot(name, who);
    }
  } catch (e) { console.log('[FATAL] ' + e.stack); }
  app.exit(0);
});
