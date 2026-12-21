'use strict';
/* 客户端"收到消息 / 文件 / 作业 / 课表"文档截图
   - 窗口：真实 Electron + 真实 renderer/*.html（未改任何客户端代码）
   - 数据：取自当前 server/data/db.json 的真实记录，仅做去重与时间归一到当天，便于展示
   - 输出：功能文档/screenshots/25~31
   - 29 / 31 为「电脑桌面全图」：先截真实透明窗口，再叠加到 1440x900 桌面场景，
     以便直观看到提醒在右下角、课表悬浮栏在桌面右侧。
*/
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const RENDERER = path.join(ROOT, '教师喊话系统-局域网版/客户端源码/renderer');
const PRELOAD = path.join(__dirname, 'mock-preload.js');
const OUT = path.join(ROOT, '功能文档/screenshots');
const DESKTOP_TMP = path.join(__dirname, '_desktop.html');
const db = JSON.parse(fs.readFileSync(path.join(ROOT, '教师喊话系统-局域网版/server/data/db.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

function todayLocal() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
const TODAY = todayLocal();
function isoAt(h, mi) { return new Date(TODAY + 'T' + String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0') + ':00').toISOString(); }
const cut = (s, n) => String(s || '').slice(0, n);

/* ---- 由真实库记录构造客户端 getState() 状态 ---- */
const room = db.classrooms.find(c => Array.isArray(db.messages) && db.messages.some(m => (m.classroom_ids || []).includes(c.id))) || db.classrooms[0];
const msgPicks = [...db.messages].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 7);
const recent = msgPicks.map((m, i) => ({
  id: m.id, sender: m.sender_name, content: m.content, priority: m.priority,
  time: isoAt([8, 9, 10, 10, 11, 14, 15][i] || 16, [5, 12, 26, 48, 3, 20, 41][i] || 8),
}));
// 学校公告也会进入"最近消息"（与 main.js handleAnnouncement 一致）
const ann = db.announcements.find(a => a.status === 'published');
if (ann) recent.unshift({ id: ann.id, sender: '学校公告', content: cut(ann.content, 60), priority: 'critical', time: isoAt(7, 55) });

const receivedFiles = db.file_transfers.map((f, i) => ({
  id: f.id, name: f.file_name, from: f.sender_name, size: f.file_size,
  at: isoAt(8 + (i % 8), (i * 7) % 60), state: 'done',
  path: 'D:\\教师喊话系统\\接收文件\\' + f.file_name,
}));
const seenSubj = new Set();
const homework = [];
for (const h of db.homework) {
  if (seenSubj.has(h.subject)) continue;
  seenSubj.add(h.subject);
  homework.push({
    id: h.id, subject: h.subject, teacherName: h.teacher_name,
    content: cut(h.content, 42), receiveDate: TODAY, createdAt: isoAt(8 + homework.length, 30),
  });
  if (homework.length >= 5) break;
}
const STATE = {
  connected: true, serverUrl: 'http://192.168.1.10:8080',
  classroomId: room.id, classroomName: room.name,
  timetableVisible: true, timetablePassthrough: true,
  fileDir: 'D:\\教师喊话系统\\接收文件', fileDirConfigured: true,
  receivedFiles, recent, homework, todayDate: TODAY,
  slideshowDuration: 15, slideshowLoop: true,
  reading: { enabled: false, state: 'IDLE' },
};
ipcMain.handle('__shot-state', () => STATE);

// 当天真实课表（timetable.html 自行按 day_of_week 过滤，这里给全表更贴近真实）
const TIMETABLE = (db.timetable || []).slice();

// 每截完一张就销毁窗口，必须阻止 Electron 在"最后一个窗口关闭"时自动退出
app.on('window-all-closed', () => {});

app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

function makeWin(opts) {
  return new BrowserWindow(Object.assign({
    show: true, x: -3200, y: -3200, backgroundColor: '#ffffff',
    webPreferences: { preload: PRELOAD, backgroundThrottling: false, contextIsolation: true, nodeIntegration: false },
  }, opts));
}
async function capture(win, png) {
  await sleep(650);
  const img = await win.webContents.capturePage();
  return png ? img.toPNG() : img.toJPEG(80);
}
async function shot(name, win, png) {
  const buf = await capture(win, png);
  fs.writeFileSync(path.join(OUT, name + (png ? '.png' : '.jpg')), buf);
  console.log('[SHOT] ' + name + ' ' + buf.length + ' B');
  return buf;
}
async function clickTab(win, tab) {
  await win.webContents.executeJavaScript('document.querySelector(".tab[data-tab=\'' + tab + '\']").click()');
  await sleep(450);
}
async function loadQuery(win, file, query) {
  const url = pathToFileURL(file).href + '?' + new URLSearchParams(query).toString();
  try { await win.loadURL(url); return true; }
  catch (e) {
    console.log('[LOAD-FAIL] ' + file + ' ' + e.message.split('\n')[0]);
    await win.loadFile(file); // 退回无 query，由调用方注入 DOM
    return false;
  }
}

/* ---- 桌面场景：1440x900 = 桌面 1440x852 + 任务栏 48 ---- */
function desktopHtml(railB64, toastB64) {
  const railImg = railB64 ? '<img class="rail" src="data:image/png;base64,' + railB64 + '">' : '';
  const toastImg = toastB64 ? '<img class="toast" src="data:image/png;base64,' + toastB64 + '">' : '';
  const icon = (glyph, label, color) => '<div class="ico"><span style="background:' + color + '">' + glyph + '</span><em>' + label + '</em></div>';
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:1440px;height:900px;overflow:hidden;font-family:"Microsoft YaHei","PingFang SC",sans-serif}
  .desk{position:relative;width:1440px;height:852px;overflow:hidden;
    background:
      radial-gradient(900px 620px at 68% 18%, rgba(56,120,190,.42), transparent 70%),
      radial-gradient(760px 620px at 12% 84%, rgba(120,70,170,.32), transparent 72%),
      linear-gradient(150deg,#0d1b34 0%,#14294b 42%,#0a1426 100%);}
  .desk:after{content:"";position:absolute;inset:0;pointer-events:none;
    background:repeating-linear-gradient(0deg,rgba(255,255,255,.012) 0 1px,transparent 1px 3px)}
  .brand{position:absolute;left:44px;top:38px;color:rgba(255,255,255,.30);font-size:13px;letter-spacing:.28em}
  .brand b{display:block;font-size:30px;letter-spacing:.06em;color:rgba(255,255,255,.42);font-weight:600;margin-bottom:10px}
  .icons{position:absolute;left:26px;top:120px;display:flex;flex-direction:column;gap:22px}
  .ico{width:86px;display:flex;flex-direction:column;align-items:center;gap:6px;color:#e7eef8;text-shadow:0 1px 4px rgba(0,0,0,.7)}
  .ico span{width:42px;height:42px;border-radius:9px;display:flex;align-items:center;justify-content:center;
    font-size:17px;font-weight:700;color:#fff;box-shadow:0 6px 16px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.18)}
  .ico em{font-style:normal;font-size:12px;letter-spacing:.02em;text-align:center;line-height:1.35}
  .course{position:absolute;left:270px;top:150px;width:760px;height:520px;border-radius:12px;overflow:hidden;
    background:linear-gradient(160deg,rgba(255,255,255,.96),rgba(232,238,248,.94));
    box-shadow:0 26px 70px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.45)}
  .course .bar{height:38px;background:#e9edf4;display:flex;align-items:center;padding:0 14px;gap:8px;
    font-size:12px;color:#5b6675;border-bottom:1px solid #d6dce6}
  .course .bar i{width:9px;height:9px;border-radius:50%;background:#c7ced9;display:inline-block;margin-right:4px}
  .course .bar .t{margin-left:10px;color:#374151;font-weight:600}
  .course .body{padding:44px 56px}
  .course .k{font-size:14px;color:#f97316;letter-spacing:.3em;font-weight:700}
  .course h1{font-size:52px;color:#142238;margin:22px 0 18px;letter-spacing:.04em}
  .course p{font-size:20px;color:#4b5563;line-height:1.9}
  .course .line{width:120px;height:5px;background:#ff6b2c;border-radius:4px;margin:34px 0 0}
  .course .foot{position:absolute;bottom:26px;right:36px;font-size:13px;color:#9aa4b2}
  .rail{position:absolute;right:0;top:0;width:64px;height:852px}
  .toast{position:absolute;right:16px;bottom:16px;width:344px;height:122px}
  .taskbar{width:1440px;height:48px;background:rgba(16,22,34,.86);border-top:1px solid rgba(255,255,255,.10);
    display:flex;align-items:center;justify-content:center;position:relative}
  .tbicons{display:flex;align-items:center;gap:8px}
  .tbi{width:34px;height:34px;border-radius:8px;display:flex;align-items:center;justify-content:center;
    font-size:15px;color:#fff;font-weight:700;box-shadow:0 2px 8px rgba(0,0,0,.3)}
  .tbright{position:absolute;right:20px;top:0;height:48px;display:flex;align-items:center;gap:16px;
    color:#e6ecf5;font-size:12px;letter-spacing:.03em}
  .tbright .clock{text-align:right;line-height:1.35}
  .tbright .dots{display:flex;gap:5px}.tbright .dots i{width:5px;height:5px;border-radius:50%;background:#8fa0b6;display:block}
  </style></head><body>
  <div class="desk">
    <div class="brand"><b>TEACHER BROADCAST SYSTEM</b>高一A1 · 教室一体机</div>
    <div class="icons">
      ${icon('此', '此电脑', '#3b82f6')}
      ${icon('课', '教学课件', '#f59e0b')}
      ${icon('T', '教师喊话系统', '#ff6b2c')}
      ${icon('回', '回收站', '#64748b')}
    </div>
    <div class="course">
      <div class="bar"><i></i><i></i><i></i><span class="t">课堂教学 · 课件展示</span></div>
      <div class="body"><div class="k">CLASSROOM</div><h1>课堂正在进行</h1>
        <p>一体机桌面保持课件展示，系统提醒以悬浮方式出现，<br>不打断正常教学。</p><div class="line"></div></div>
      <div class="foot">1920 × 1080 · 教学投屏</div>
    </div>
    ${railImg}${toastImg}
  </div>
  <div class="taskbar">
    <div class="tbicons">
      <div class="tbi" style="background:#2563eb">⊞</div>
      <div class="tbi" style="background:#f59e0b">课</div>
      <div class="tbi" style="background:#ff6b2c">T</div>
      <div class="tbi" style="background:#334155">▣</div>
    </div>
    <div class="tbright"><div class="dots"><i></i><i></i><i></i></div><div class="clock">10:58<br>2026/12/18</div></div>
  </div>
  </body></html>`;
}
async function desktopShot(name, railB64, toastB64) {
  fs.writeFileSync(DESKTOP_TMP, desktopHtml(railB64, toastB64), 'utf8');
  const win = makeWin({ width: 1440, height: 900, frame: false, backgroundColor: '#0d1b34' });
  await win.loadFile(DESKTOP_TMP);
  await win.webContents.insertCSS('*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}');
  await shot(name, win);
  win.destroy();
}

app.whenReady().then(async () => {
  try {
    /* 1. 客户端主界面三标签 */
    const main = makeWin({ width: 1180, height: 820 });
    await main.loadFile(path.join(RENDERER, 'index.html'));
    await sleep(900);
    await shot('25-client-recent-messages', main);
    await clickTab(main, 'file');
    await shot('26-client-received-files', main);
    await clickTab(main, 'hw');
    await shot('27-client-today-homework', main);
    main.destroy();

    /* 2. 全屏新消息通知（紧急消息） */
    const notice = makeWin({ width: 1440, height: 900 });
    const msg = db.messages.find(m => m.priority === 'urgent') || db.messages[0];
    const viewData = {
      kind: 'message', sender: msg.sender_name, content: msg.content,
      priority: 'urgent', mode: 'urgent', duration: 20, tts: false,
    };
    const noticeOk = await loadQuery(notice, path.join(RENDERER, 'notify.html'), { data: JSON.stringify(viewData) });
    if (!noticeOk) {
      await notice.webContents.executeJavaScript(`(function(){
        document.body.className='urgent with-progress';
        document.getElementById('tag').textContent='紧急消息 · ${msg.sender_name}';
        document.getElementById('title').textContent='${msg.sender_name}';
        document.getElementById('text').textContent=${JSON.stringify(msg.content)};
        document.getElementById('progressFill').style.animationDuration='20s';
        document.getElementById('countdown').textContent='20 秒';
      })()`);
    }
    await sleep(900);
    await shot('28-client-message-popup', notice);
    notice.destroy();

    /* 3. 右下角"新文件"轻提醒（先截真实透明窗口，再放进桌面全图） */
    const f = db.file_transfers.find(x => /docx$/i.test(x.file_name)) || db.file_transfers[0];
    const toastPayload = { type: 'file', name: f.file_name, from: f.sender_name, size: f.file_size, time: isoAt(10, 30) };
    const toast = makeWin({ width: 344, height: 122, transparent: true, frame: false, backgroundColor: '#00000000' });
    const toastOk = await loadQuery(toast, path.join(RENDERER, 'toast.html'), {
      data: JSON.stringify(toastPayload), kind: 'file', title: '新文件', icon: '文', kindText: '文件',
    });
    if (!toastOk) {
      await toast.webContents.executeJavaScript(`(function(){
        document.documentElement.style.setProperty('--accent','#38bdf8');
        document.getElementById('icon').textContent='文';
        document.getElementById('title').textContent='新文件';
        document.getElementById('kind').textContent='文件';
        document.getElementById('meta').innerHTML='<span class="who">${f.sender_name}</span><span>·</span><span>10:30</span>';
        document.getElementById('body').innerHTML='<div class="file-line">${f.file_name.replace(/'/g, "\\'")}</div><div class="meta" style="margin:4px 0 0">已保存到接收目录 · 277.0 KB</div>';
      })()`);
    }
    const toastB64 = (await capture(toast, true)).toString('base64');
    toast.destroy();
    await desktopShot('29-client-file-toast', '', toastB64);

    /* 3b. 桌面右侧课表悬浮栏（真实 timetable.html + 当天真实课表数据） */
    const rail = makeWin({ width: 64, height: 852, transparent: true, frame: false, backgroundColor: '#00000000' });
    await rail.loadFile(path.join(RENDERER, 'timetable.html'));
    await rail.webContents.insertCSS('*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}');
    await sleep(400);
    rail.webContents.send('timetable', TIMETABLE);
    const railB64 = (await capture(rail, true)).toString('base64');
    rail.destroy();
    await desktopShot('31-client-timetable-desktop', railB64, '');

    /* 4. 今日作业全屏幻灯片 */
    const slides = makeWin({ width: 1600, height: 900, backgroundColor: '#0e0d0c' });
    await slides.loadFile(path.join(RENDERER, 'homework-slideshow.html'));
    await sleep(500);
    slides.webContents.send('slideshow-data', { homework: STATE.homework, duration: 15, loop: true, today: TODAY });
    await sleep(900);
    await shot('30-client-homework-slideshow', slides);
    slides.destroy();
    try { fs.unlinkSync(DESKTOP_TMP); } catch (e) {}
    console.log('[DONE] state: recent=' + recent.length + ' files=' + receivedFiles.length + ' homework=' + homework.length + ' timetable=' + TIMETABLE.length + ' room=' + room.name + ' today=' + TODAY);
  } catch (e) { console.log('[FATAL] ' + e.stack); }
  app.exit(0);
});
