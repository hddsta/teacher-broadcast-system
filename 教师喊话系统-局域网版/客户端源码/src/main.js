'use strict';

const { app, BrowserWindow, ipcMain, screen, shell, Tray, Menu, nativeImage, dialog } = require('electron');
const WebSocket = require('ws');
const fs = require('node:fs');
const path = require('node:path');
const reading = require('./reading.js'); // 读书声激励：默认关闭，显式开启才采集麦克风（不破坏原有功能）
const overlay = require('./window-lift'); // 全屏播放期间的浮层置顶管理（不中断外部 PPT/视频播放）

// 读书声采集：采集窗是隐藏 1x1 窗口，必须在 app ready 前关闭 Chromium 的后台节流与
// 音频自动播放限制，否则隐藏窗口的 setInterval 采样与 AudioContext 会被暂停 → 波形永远不动。
// 这几个开关只影响本客户端进程，不影响浏览器/系统。
try {
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.commandLine.appendSwitch('disable-background-timer-throttling');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
} catch (e) {}

const CONFIG_PATH = path.join(app.getPath('userData'), 'teacher-shout-client-config.json');
const CONFIG_BACKUP = path.join(app.getPath('userData'), 'teacher-shout-client-config.backup.json');
const BINDING_LOG = path.join(app.getPath('userData'), 'binding-events.log');
const ANON_KEY = 'teacher-shout-local-anon-key';
const RENDERER = path.join(__dirname, '..', 'renderer');
// 窗口 / 任务栏 / 托盘 / 安装包统一使用同一喇叭图标
const APP_ICON = path.join(RENDERER, 'app.ico');
const TRAY_ICON = fs.existsSync(APP_ICON) ? APP_ICON : path.join(RENDERER, 'tray.png');

let config = loadConfig();
let setupWindow = null;
let mainWindow = null;
let tray = null;
let isQuitting = false;        // 仅在「彻底退出」时置 true，放行窗口关闭并阻止继续隐藏
let autostartEnabled = false;  // 开机自启的实际系统状态（托盘菜单展示用）
let socket = null;
let heartbeatTimer = null;
let reconnectTimer = null;
let connected = false;
let timetableWindow = null;
let timetableEntries = [];
let timetableTimer = null;
let slideshowWindow = null;
let homeworkRows = [];         // 服务端下发的全部作业（含历史），展示时按"接收日期=今天"过滤
let homeworkDayKey = '';       // 上次渲染的本地日期，用于跨天自动清空
let homeworkDayTimer = null;   // 跨天检测定时器
const toastWindows = [];       // 右下角 toast 小窗（作业/文件提醒），按创建顺序堆叠
const seenHomeworkIds = new Set();   // 已弹过提醒的作业，避免刷新/重连重复弹
const seenFileToastIds = new Set();  // 已弹过提醒的文件
const recent = [];
const seenMessageIds = new Set();
const seenAnnouncementIds = new Set();
let readingEngine = null;      // 读书声激励引擎（app.whenReady 中实例化）

/** 本地日期 YYYY-MM-DD（不使用 toISOString，避免 UTC 偏移导致跨天错位） */
function todayLocal() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** 绑定状态变更 / 配置异常留痕，便于事后定位「无故失去绑定」 */
function bindingEvent(action, detail) {
  try {
    fs.appendFileSync(BINDING_LOG,
      JSON.stringify({ at: new Date().toISOString(), action, detail: detail || {} }) + '\n', 'utf8');
  } catch (_) { /* ignore */ }
}

function loadConfig() {
  const base = {
    serverUrl: '', token: '', classroomId: '', classroomName: '',
    timetableVisible: true,     timetablePassthrough: true,
    fileDir: '', receivedFiles: [], ignoredFileIds: [], ignoredMessageIds: [],
    slideshowDuration: 15,      // 幻灯片每页停留秒数，默认 15
    slideshowLoop: true,        // 幻灯片循环播放
    // 读书声激励：上报所需的班级归属与声压校准（Q1 未定标，readingCal 为占位默认）
    readingGrade: '',           // 本一体机所属年级（用于按年级规则匹配与指标归类）
    readingSchoolId: '',        // 本校 ID（单校模式，可留空）
    readingCal: 90,             // dBFS→相对分贝校准偏移（默认90：读书声≈60dB）；34为旧占位值会永不达标，引擎自动纠正
    readingAutoEnabled: true,   // 读书时段内自动打开激励台并采集；在 config.json 设 false 可关闭
    autoStartEnabled: true,     // 是否开机自动启动（托盘可切换）
    autoStartConfigured: false, // 是否已把自启写入系统；仅首次启动写入，之后尊重用户选择
  };
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('配置内容不是对象');
      return Object.assign({}, base, parsed);
    }
  } catch (e) {
    // 主配置损坏：保留现场副本，再尝试用上次有效备份恢复，避免静默变成「未绑定」
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      if (fs.existsSync(CONFIG_PATH)) fs.copyFileSync(CONFIG_PATH, CONFIG_PATH.replace(/\.json$/, '.corrupt-' + stamp + '.json'));
    } catch (_) { /* ignore */ }
    bindingEvent('load-config-failed', { error: String((e && e.message) || e) });
    try {
      if (fs.existsSync(CONFIG_BACKUP)) {
        const bak = JSON.parse(fs.readFileSync(CONFIG_BACKUP, 'utf8'));
        if (bak && typeof bak === 'object') {
          const restored = Object.assign({}, base, bak);
          if (restored.serverUrl && restored.classroomId) {
            fs.writeFileSync(CONFIG_PATH, JSON.stringify(restored, null, 2), 'utf8');
            bindingEvent('load-config-restored-from-backup', {
              serverUrl: restored.serverUrl, classroomName: restored.classroomName,
            });
            return restored;
          }
        }
      }
    } catch (_) { /* ignore */ }
  }
  return base;
}

function saveConfig(next) {
  config = Object.assign({}, config, next);
  const dir = path.dirname(CONFIG_PATH);
  fs.mkdirSync(dir, { recursive: true });
  // 原子写：先写临时文件再 rename，避免写盘中断导致主配置半截损坏
  const tmp = CONFIG_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8');
  fs.renameSync(tmp, CONFIG_PATH);
  // 仅在绑定信息有效时更新备份，防止解绑后的空配置把备份覆盖掉
  if (config.serverUrl && config.classroomId) {
    try {
      const btmp = CONFIG_BACKUP + '.tmp';
      fs.writeFileSync(btmp, JSON.stringify(config, null, 2), 'utf8');
      fs.renameSync(btmp, CONFIG_BACKUP);
    } catch (e) { bindingEvent('backup-failed', { error: String((e && e.message) || e) }); }
  }
}

function normalizeBase(url) {
  let s = String(url || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  return s;
}

async function api(base, endpoint, options = {}) {
  const { method = 'GET', body, query } = options;
  let url = normalizeBase(base) + endpoint;
  if (query) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) params.set(k, String(v));
    url += '?' + params.toString();
  }
  const res = await fetch(url, {
    method,
    headers: {
      'apikey': ANON_KEY,
      'Authorization': 'Bearer ' + ANON_KEY,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  if (!res.ok) throw new Error((data && data.message) || ('服务端返回 ' + res.status));
  return data;
}

function log(...args) { console.log('[客户端]', ...args); }

/* ------------------------------------------------------------------ */
/* 文件接收                                                            */
/* ------------------------------------------------------------------ */

function defaultFileDir() {
  return path.join(app.getPath('documents'), '教师喊话系统接收文件');
}
function currentFileDir() {
  return String(config.fileDir || '').trim() || defaultFileDir();
}
function safeFileName(name) {
  const base = path.basename(String(name || 'file'));
  const cleaned = base.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim();
  return cleaned.slice(0, 120) || 'file';
}
/** 目录有效性 + 权限校验：先创建，再写入探针文件验证可写 */
function checkFileDir(dir, create = false) {
  try {
    const target = String(dir || '').trim();
    if (!target) return { ok: false, message: '目录不能为空' };
    if (create) fs.mkdirSync(target, { recursive: true });
    if (!fs.existsSync(target)) return { ok: false, message: '目录不存在：' + target };
    if (!fs.statSync(target).isDirectory()) return { ok: false, message: '该路径不是文件夹：' + target };
    const probe = path.join(target, '.writecheck-' + process.pid + '-' + Date.now());
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return { ok: true, message: '目录可写' };
  } catch (e) {
    return { ok: false, message: '目录不可写：' + e.message };
  }
}
function uniqueFilePath(dir, name) {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let target = path.join(dir, name);
  for (let i = 2; i < 1000 && fs.existsSync(target); i++) {
    target = path.join(dir, `${stem} (${i})${ext}`);
  }
  return fs.existsSync(target) ? path.join(dir, `${stem}-${Date.now()}${ext}`) : target;
}
function pushReceived(entry) {
  const list = [entry, ...(config.receivedFiles || []).filter(x => x.id !== entry.id)].slice(0, 200);
  saveConfig({ receivedFiles: list });
  notifyMain();
}
/** 仅删除客户端本地文件记录，绝不触碰服务端 file_transfers 表 */
function deleteLocalReceived(id) {
  const key = String(id || '');
  const list = (config.receivedFiles || []).filter(x => x.id !== key);
  // 记入忽略列表：防止重连时 fetchFileTransfers 把同一条服务端记录重新下载导致“删了又回来”
  const ignored = [...new Set([...(config.ignoredFileIds || []), key])].slice(-500);
  saveConfig({ receivedFiles: list, ignoredFileIds: ignored });
  notifyMain();
  return { ok: true };
}
/** 清空客户端本地文件记录（不影响服务端与已落盘文件） */
function clearLocalReceived() {
  const ignored = [...new Set([...(config.ignoredFileIds || []), ...(config.receivedFiles || []).map(x => x.id)])].slice(-500);
  saveConfig({ receivedFiles: [], ignoredFileIds: ignored });
  notifyMain();
  return { ok: true };
}
/** 仅删除客户端本地最近消息/公告记录，绝不触碰服务端数据 */
function deleteLocalRecent(id) {
  const key = String(id || '');
  const idx = recent.findIndex(x => String(x.id) === key);
  if (idx >= 0) { recent.splice(idx, 1); notifyMain(); }
  return { ok: true };
}
function clearLocalRecent() {
  recent.length = 0;
  notifyMain();
  return { ok: true };
}
async function downloadFileTransfer(row) {
  if (!row || row.status !== 'sent') return;
  const ids = Array.isArray(row.classroom_ids) ? row.classroom_ids : [];
  if (!ids.includes(config.classroomId)) return;
  const id = String(row.id || '');
  // 用户在本机删除/清理过的记录不再重新下载
  if ((config.ignoredFileIds || []).includes(id)) return;
  const name = safeFileName(row.file_name || '文件');
  const baseEntry = {
    id, name, size: Number(row.file_size) || 0,
    from: String(row.sender_name || ''), at: new Date().toISOString(),
  };
  if ((config.receivedFiles || []).some(x => x.id === id && x.state === 'done')) return;
  const dir = currentFileDir();
  const checked = checkFileDir(dir, true);
  if (!checked.ok) { pushReceived({ ...baseEntry, state: 'error', path: '', message: checked.message }); return; }
  try {
    const key = path.basename(String(row.storage_path || '').replace(/\\/g, '/'));
    const url = normalizeBase(config.serverUrl) + '/storage/v1/object/public/files/' + encodeURIComponent(key);
    const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!res.ok) throw new Error('下载失败（HTTP ' + res.status + '）');
    const buf = Buffer.from(await res.arrayBuffer());
    const target = uniqueFilePath(dir, name);
    fs.writeFileSync(target, buf);
    pushReceived({ ...baseEntry, state: 'done', path: target, size: buf.length, message: '' });
    // 右下角文件提醒（同一次会话内每个文件只弹一次）
    if (!seenFileToastIds.has(id)) {
      seenFileToastIds.add(id);
      showToast({
        type: 'file',
        name,
        from: baseEntry.from || '老师',
        size: buf.length,
        time: baseEntry.at,
      });
    }
    try {
      const receivedBy = [...(Array.isArray(row.received_by) ? row.received_by : []), config.classroomId];
      await api(config.serverUrl, '/rest/v1/file_transfers?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH', body: { received_by: [...new Set(receivedBy)] },
      });
    } catch (_) { /* 回执失败不影响本地落盘，前端仍显示已接收 */ }
  } catch (e) {
    pushReceived({ ...baseEntry, state: 'error', path: '', message: e.message || '下载失败' });
  }
}

/* ------------------------------------------------------------------ */
/* 窗口                                                                */
/* ------------------------------------------------------------------ */

function createSetupWindow() {
  if (setupWindow && !setupWindow.isDestroyed()) { setupWindow.focus(); return; }
  setupWindow = new BrowserWindow({
    width: 640, height: 600, resizable: false,
    title: 'Teacher Broadcast System · 设备绑定',
    icon: APP_ICON,
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
  });
  setupWindow.loadFile(path.join(RENDERER, 'setup.html'));
  setupWindow.on('closed', () => { setupWindow = null; });
}

function createMainWindow() {
  // 幂等：已存在就不新建窗口，只把它显示出来
  if (mainWindow && !mainWindow.isDestroyed()) return restoreMainWindow();
  mainWindow = new BrowserWindow({
    width: 760, height: 560, minWidth: 620, minHeight: 460,
    title: 'Teacher Broadcast System · 教室一体机',
    icon: APP_ICON,
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
  });
  mainWindow.loadFile(path.join(RENDERER, 'index.html'));
  // 点击标题栏关闭按钮：不结束进程、不销毁窗口，只隐藏；托盘图标与后台监控继续常驻。
  // 重复关闭只是重复 hide，幂等无副作用。
  mainWindow.on('close', (e) => {
    if (isQuitting) return;              // 彻底退出时放行，避免 hide 阻止退出留下残留进程
    e.preventDefault();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  return mainWindow;
}

/** 恢复主界面：隐藏→显示、最小化→还原、置前；不新建窗口、不新建托盘图标 */
function restoreMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }
  return createMainWindow();
}

/** 解绑/重新绑定等确实需要销毁主窗口的内部场景（不属于「点击关闭按钮」） */
function destroyMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.destroy();
  mainWindow = null;
}

function trayTemplate() {
  const visible = config.timetableVisible !== false;
  const passthrough = config.timetablePassthrough !== false;
  const readingOn = !!(readingEngine && readingEngine.isEnabled());
  const rs = readingEngine ? readingEngine.getState() : null;
  const stageOpen = !!(rs && rs.stageOpen);
  const stageMin = !!(rs && rs.stageMinimized);
  const items = [
    { label: '恢复主界面', click: () => restoreMainWindow() },
    { label: visible ? '隐藏课表悬浮栏' : '显示课表悬浮栏', click: () => toggleTimetable() },
    { label: passthrough ? '关闭课表鼠标穿透' : '恢复课表鼠标穿透', click: () => togglePassthrough() },
    { label: readingOn ? '关闭读书声激励' : '开启读书声激励', click: () => { toggleReading(); refreshTray(); } },
  ];
  // 激励台在最上层且最小化后可能不在前台：托盘提供显式恢复入口（最小化/关闭后都能找回）
  if (stageMin) {
    items.push({ label: '恢复读书激励台（已最小化）', click: () => { if (readingEngine) readingEngine.showStage(); refreshTray(); } });
  } else if (stageOpen) {
    items.push({ label: '显示读书激励台', click: () => { if (readingEngine) readingEngine.showStage(); refreshTray(); } });
  } else if (readingOn) {
    items.push({ label: '打开读书激励台', click: () => { if (readingEngine) readingEngine.showStage(); refreshTray(); } });
  }
  items.push({ type: 'separator' });
  items.push({ label: '开机自动启动', type: 'checkbox', checked: autostartEnabled,
    click: () => setAutoStart(!autostartEnabled) });
  items.push({ type: 'separator' });
  items.push({ label: '彻底退出', click: () => quitApp() });
  return items;
}

function refreshTray() {
  if (tray && !tray.isDestroyed()) tray.setContextMenu(Menu.buildFromTemplate(trayTemplate()));
}

function createTray() {
  // 幂等：全流程只保留一个托盘图标；重复调用只刷新菜单，绝不 new 第二个 Tray
  if (tray && !tray.isDestroyed()) { refreshTray(); return; }
  try {
    // 与窗口/任务栏/安装包使用同一图标，保证三处完全一致。
    const icon = fs.existsSync(TRAY_ICON) ? nativeImage.createFromPath(TRAY_ICON) : nativeImage.createEmpty();
    tray = new Tray(icon);
    tray.setToolTip('Teacher Broadcast System · 教师喊话系统');
    // 左键单击托盘：激励台被最小化时直接还原；否则恢复主界面。右键仍弹出完整菜单。
    tray.on('click', () => {
      try {
        if (readingEngine) {
          const st = readingEngine.getState();
          if (st.stageMinimized) { readingEngine.showStage(); refreshTray(); return; }
        }
        restoreMainWindow();
      } catch (_) {}
    });
    refreshTray();
  } catch (e) { log('托盘图标不可用：' + e.message); }
}

/** 开机自启：首次启动按默认开启写入系统，之后尊重用户在托盘的切换，不强制改回 */
function applyAutoStart() {
  try {
    if (!config.autoStartConfigured) {
      app.setLoginItemSettings({ openAtLogin: config.autoStartEnabled !== false });
      saveConfig({ autoStartConfigured: true });
    }
    autostartEnabled = !!app.getLoginItemSettings().openAtLogin;
  } catch (e) { log('[自启] 配置失败：' + e.message); }
}

function setAutoStart(on) {
  try {
    app.setLoginItemSettings({ openAtLogin: !!on });
    autostartEnabled = !!app.getLoginItemSettings().openAtLogin;
    saveConfig({ autoStartEnabled: autostartEnabled, autoStartConfigured: true });
  } catch (e) { log('[自启] 切换失败：' + e.message); }
  refreshTray();
}

/** 停止所有后台工作并释放托盘，供「彻底退出」与 before-quit 共用（幂等） */
function cleanupBackground() {
  try { stopMonitor(); } catch (_) {}
  if (timetableTimer) { clearInterval(timetableTimer); timetableTimer = null; }
  if (homeworkDayTimer) { clearInterval(homeworkDayTimer); homeworkDayTimer = null; }
  try { closeAllToasts(); } catch (_) {}
  try { closeTimetableWindow(); } catch (_) {}
  try { closeSlideshowWindow(); } catch (_) {}
  try { overlay.clear(); } catch (_) {}
  try { if (readingEngine) readingEngine.dispose(); } catch (_) {}
  if (tray && !tray.isDestroyed()) { try { tray.destroy(); } catch (_) {} }
  tray = null;
}

/** 彻底退出：显式清理后退出，保证不残留托盘图标与后台进程 */
function quitApp() {
  if (isQuitting) return;               // 重复点击「彻底退出」不重复清理
  isQuitting = true;
  cleanupBackground();
  try { if (setupWindow && !setupWindow.isDestroyed()) setupWindow.destroy(); } catch (_) {}
  try { destroyMainWindow(); } catch (_) {}
  app.quit();
  // 兜底：极端情况下 quit 被拦截时强制结束，避免残留进程
  setTimeout(() => { try { app.exit(0); } catch (_) {} }, 3000).unref();
}

/* ------------------------------------------------------------------ */
/* 课表悬浮栏                                                          */
/* ------------------------------------------------------------------ */

function sendTimetable() {
  if (timetableWindow && !timetableWindow.isDestroyed()) {
    timetableWindow.webContents.send('timetable', timetableEntries);
  }
}

function createTimetableWindow() {
  if (timetableWindow && !timetableWindow.isDestroyed()) { sendTimetable(); return; }
  const area = screen.getPrimaryDisplay().workArea;
  const width = 64;
  timetableWindow = new BrowserWindow({
    width,
    height: area.height,
    x: area.x + area.width - width,
    y: area.y,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
  });
  timetableWindow.setIgnoreMouseEvents(config.timetablePassthrough !== false, { forward: true });
  timetableWindow.setFocusable(config.timetablePassthrough === false);
  timetableWindow.loadFile(path.join(RENDERER, 'timetable.html'));
  const win = timetableWindow;
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) {
      win.show();
      overlay.register(win, { priority: overlay.PRIORITY.timetable, inactive: true });
    }
  });
  win.webContents.once('did-finish-load', () => {
    if (!win.isDestroyed()) overlay.register(win, { priority: overlay.PRIORITY.timetable, inactive: true });
  });
  win.on('closed', () => { overlay.unregister(win); if (timetableWindow === win) timetableWindow = null; });
  sendTimetable();
}

function closeTimetableWindow() {
  if (timetableWindow && !timetableWindow.isDestroyed()) timetableWindow.close();
  timetableWindow = null;
}

function toggleTimetable() {
  const visible = config.timetableVisible !== false;
  saveConfig({ timetableVisible: !visible });
  if (visible) closeTimetableWindow();
  else createTimetableWindow();
  refreshTray();
  notifyMain();
}

function togglePassthrough() {
  const passthrough = config.timetablePassthrough !== false;
  saveConfig({ timetablePassthrough: !passthrough });
  if (timetableWindow && !timetableWindow.isDestroyed()) {
    timetableWindow.setIgnoreMouseEvents(!passthrough, { forward: true });
    timetableWindow.setFocusable(passthrough);
  }
  refreshTray();
  notifyMain();
}

/* ------------------------------------------------------------------ */
/* 今日作业全屏幻灯片                                                  */
/* ------------------------------------------------------------------ */

function pushSlideshowData() {
  if (slideshowWindow && !slideshowWindow.isDestroyed()) {
    slideshowWindow.webContents.send('slideshow-data', {
      homework: todayHomework(),
      duration: Number(config.slideshowDuration) || 15,
      loop: config.slideshowLoop !== false,
      today: todayLocal(),
    });
  }
}

function createSlideshowWindow() {
  if (slideshowWindow && !slideshowWindow.isDestroyed()) {
    overlay.reveal(slideshowWindow, {
      coverDisplay: true, display: screen.getPrimaryDisplay(),
      inactive: false, focus: true, priority: overlay.PRIORITY.slideshow,
    });
    pushSlideshowData();
    return;
  }
  const display = screen.getPrimaryDisplay();
  const area = display.workArea;
  slideshowWindow = new BrowserWindow({
    width: area.width, height: area.height, x: area.x, y: area.y,
    title: '今日作业 · 全屏播放',
    icon: APP_ICON,
    alwaysOnTop: true,
    fullscreenable: false,
    show: false,
    backgroundColor: '#0e0d0c',
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
  });
  slideshowWindow.loadFile(path.join(RENDERER, 'homework-slideshow.html'));
  const win = slideshowWindow;
  let revealed = false;
  const reveal = () => {
    if (revealed || win.isDestroyed()) return;
    revealed = true;
    overlay.reveal(win, {
      coverDisplay: true, display: screen.getPrimaryDisplay(),
      inactive: false, focus: true, priority: overlay.PRIORITY.slideshow,
    });
    pushSlideshowData();
  };
  win.once('ready-to-show', reveal);
  win.webContents.once('did-finish-load', reveal);
  setTimeout(reveal, 1200);
  win.on('closed', () => { overlay.unregister(win); if (slideshowWindow === win) slideshowWindow = null; });
}

function closeSlideshowWindow() {
  if (slideshowWindow && !slideshowWindow.isDestroyed()) slideshowWindow.close();
  slideshowWindow = null;
}

/** 跨天检测：本地日期变化时重新渲染，昨日作业自然从"当天"过滤中消失 */
function startHomeworkDayWatch() {
  if (homeworkDayTimer) return;
  homeworkDayKey = todayLocal();
  homeworkDayTimer = setInterval(() => {
    const now = todayLocal();
    if (now !== homeworkDayKey) {
      homeworkDayKey = now;
      log('日期已切换至 ' + now + '，清空昨日作业展示');
      fetchHomework();
      pushSlideshowData();
      notifyMain();
    }
  }, 30 * 1000);
}

async function fetchTimetable() {
  if (!config.serverUrl || !config.classroomId) return;
  try {
    const rows = await api(config.serverUrl, '/rest/v1/timetable', {
      query: { select: '*', order: 'period' },
    });
    timetableEntries = Array.isArray(rows) ? rows : [];
    sendTimetable();
  } catch (e) {
    log('课表加载失败：' + e.message);
  }
}

/** 拉取服务端作业（保留历史若干条，展示时按班级+当天过滤） */
let homeworkPrimed = false; // 首次拉取仅播种去重集合，不把历史作业当"新收到"弹出
async function fetchHomework() {
  if (!config.serverUrl || !config.classroomId) return;
  try {
    const rows = await api(config.serverUrl, '/rest/v1/homework', {
      query: { select: '*', order: 'created_at.desc', limit: 300 },
    });
    const freshRows = Array.isArray(rows) ? rows : [];
    const day = todayLocal();
    // 检测"新收到"的作业：本班 + 当天接收 + 已发送 + 未见过的 id
    // 兼容定时作业：之前 pending 不可见，到点升级 sent 后首次出现即提醒
    for (const r of freshRows) {
      const id = String(r.id || '');
      if (!id || seenHomeworkIds.has(id)) continue;
      const eligible = r.status !== 'pending' && r.status !== 'cancelled'
        && r.receive_date === day
        && Array.isArray(r.classroom_ids) && r.classroom_ids.includes(config.classroomId);
      if (eligible) {
        seenHomeworkIds.add(id);
        if (homeworkPrimed) {
          showToast({
            type: 'homework',
            subject: String(r.subject || ''),
            from: String(r.teacher_name || '老师'),
            content: String(r.content || '').replace(/<[^>]+>/g, '').slice(0, 120),
            time: r.sent_at || r.created_at || new Date().toISOString(),
          });
        }
      }
    }
    homeworkPrimed = true;
    homeworkRows = freshRows;
    homeworkDayKey = day;
    pushSlideshowData();
    notifyMain();
  } catch (e) { log('作业加载失败：' + e.message); }
}

/** 当日、本班、已发送的作业（按接收时间倒序），供主界面与幻灯片共用。
 *  定时未到点(pending)或已取消(cancelled)的作业不展示；无 status 的历史作业视为已发送。 */
function todayHomework() {
  const day = todayLocal();
  return homeworkRows
    .filter(r => r.status !== 'pending' && r.status !== 'cancelled')
    .filter(r => r.receive_date === day && Array.isArray(r.classroom_ids) && r.classroom_ids.includes(config.classroomId))
    .map(r => ({
      id: String(r.id || ''),
      subject: String(r.subject || ''),
      teacherName: String(r.teacher_name || ''),
      content: String(r.content || ''),
      receiveDate: String(r.receive_date || ''),
      createdAt: String(r.created_at || ''),
    }));
}

async function fetchFileTransfers() {
  if (!config.serverUrl || !config.classroomId) return;
  try {
    const rows = await api(config.serverUrl, '/rest/v1/file_transfers', {
      query: { select: '*', status: 'eq.sent', order: 'created_at.desc', limit: 50 },
    });
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      if (Array.isArray(row.classroom_ids) && row.classroom_ids.includes(config.classroomId)) {
        downloadFileTransfer(row);
      }
    }
  } catch (e) { log('文件记录加载失败：' + e.message); }
}

function notifyMain() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('state', getState());
  }
}

function getState() {
  return {
    connected,
    serverUrl: config.serverUrl || '',
    token: config.token || '',
    classroomId: config.classroomId || '',
    classroomName: config.classroomName || '',
    timetableVisible: config.timetableVisible !== false,
    timetablePassthrough: config.timetablePassthrough !== false,
    fileDir: currentFileDir(),
    fileDirConfigured: !!String(config.fileDir || '').trim(),
    receivedFiles: (config.receivedFiles || []).slice(0, 200),
    recent: recent.slice(0, 200),
    homework: todayHomework(),
    todayDate: todayLocal(),
    slideshowDuration: Number(config.slideshowDuration) || 15,
    slideshowLoop: config.slideshowLoop !== false,
    reading: readingEngine ? readingEngine.getState() : { enabled: false, state: 'IDLE', threshold: 0, peak: 0 },
  };
}

/* ------------------------------------------------------------------ */
/* 消息通知                                                            */
/* ------------------------------------------------------------------ */

function notifyMode(payload) {
  if (payload.priority === 'critical') return 'critical';
  if (payload.priority === 'urgent') return 'urgent';
  if (payload.kind === 'announcement') return 'announcement';
  return 'normal';
}

function estimateSpeechSeconds(text) {
  const len = String(text || '').replace(/<[^>]+>/g, '').length;
  return Math.max(8, Math.min(70, Math.ceil(len / 4) + 3));
}

function showNotify(payload) {
  const mode = notifyMode(payload);
  const duration = (mode === 'urgent' || mode === 'announcement')
    ? estimateSpeechSeconds(payload.content)
    : 0;

  // 所有提醒都覆盖整屏显示；特急窗口不自动关闭，需手动点关闭。
  // 不用 Electron fullscreen（会触发系统全屏过渡与外部 PPT/视频全屏互斥），
  // 改由 window-lift 用手动 bounds 覆盖整屏 + screen-saver 最高置顶层。
  const win = new BrowserWindow({
    fullscreen: false,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: true,
    // 先隐藏，等 notify.html 把文字填好再显示，避免「全屏后先一阵空白才出现文字」
    show: false,
    backgroundColor: '#0c0b0a',
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
  });
  win.notifyMode = mode;

  const viewData = Object.assign({}, payload, { mode, duration });
  const data = encodeURIComponent(JSON.stringify(viewData));
  win.loadFile(path.join(RENDERER, 'notify.html'), { query: { data } });

  // ready-to-show 在页面首次渲染后触发（此时 notify.html 末尾的同步脚本已把标题/正文写入 DOM）。
  // did-finish-load 与短超时作为兜底，防止个别显卡/透明窗口下 ready-to-show 不触发导致窗口永不显示。
  let revealed = false;
  const reveal = () => {
    if (revealed || win.isDestroyed()) return;
    revealed = true;
    // showInactive + 可聚焦：可见、置顶、可点击关闭，但不抢走外部全屏播放器的键盘焦点
    overlay.reveal(win, {
      coverDisplay: true, display: screen.getPrimaryDisplay(),
      inactive: true, focus: false, priority: overlay.PRIORITY.notify,
    });
  };
  win.once('ready-to-show', reveal);
  win.webContents.once('did-finish-load', reveal);
  setTimeout(reveal, 1200);
  win.on('closed', () => overlay.unregister(win));

  if (mode === 'normal') {
    setTimeout(() => { if (!win.isDestroyed()) win.close(); }, 25000);
  } else if (mode === 'urgent' || mode === 'announcement') {
    // 语音播报结束后由渲染进程通知关闭；这里是兜底超时，防止系统没有中文语音。
    setTimeout(() => { if (!win.isDestroyed()) win.close(); }, (duration + 8) * 1000);
  }
  // critical：不设置自动关闭，等用户手动关闭。
}

/* --- 右下角轻量提醒（作业 / 文件）：不抢焦点、不进任务栏，5 秒自动消失 --- */
const TOAST_W = 344;
const TOAST_H = 122;
const TOAST_MARGIN = 18;
const TOAST_GAP = 10;
const TOAST_LIFE_MS = 5000;

function toastPosition(index) {
  const area = screen.getPrimaryDisplay().workArea;
  const x = area.x + area.width - TOAST_W - TOAST_MARGIN;
  const y = area.y + area.height - TOAST_MARGIN - (index + 1) * TOAST_H - index * TOAST_GAP;
  return { x, y };
}

function relayoutToasts() {
  const alive = toastWindows.filter(w => w && !w.isDestroyed());
  alive.forEach((win, i) => {
    const p = toastPosition(i);
    win.setPosition(p.x, p.y);
  });
}

function showToast(payload) {
  // 同时最多保留 4 个，超出时关掉最旧的
  while (toastWindows.length >= 4) {
    const oldest = toastWindows.shift();
    if (oldest && !oldest.isDestroyed()) oldest.close();
  }
  const win = new BrowserWindow({
    width: TOAST_W, height: TOAST_H,
    frame: false, transparent: true,
    alwaysOnTop: true, skipTaskbar: true, focusable: false,
    resizable: false, movable: false, show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
  });
  const p = payload || {};
  const isFile = p.type === 'file';
  // JSON 体（可能因 url.format 二次编码，渲染层自行多层解码）
  const data = encodeURIComponent(JSON.stringify(p));
  // 独立纯文本参数：标题/图标/类型标签由主进程直接算好，绕开 JSON 解码链路，
  // 确保“文件提醒”永远不会被误判成“新作业”（纯文本经 url.format 只编码一层）。
  const query = {
    data,
    kind: isFile ? 'file' : 'homework',
    title: isFile ? '新文件' : '新作业',
    icon: isFile ? '文' : '作',
    kindText: isFile ? '文件' : (p.subject || '作业'),
  };
  win.loadFile(path.join(RENDERER, 'toast.html'), { query });
  // 透明窗口在部分一体机/显卡环境下 ready-to-show 可能不触发，导致文件与作业提醒完全不显示。
  // 补 did-finish-load 与短超时兜底，保证提醒至少会显示一次。
  let toastShown = false;
  const revealToast = () => {
    if (toastShown || win.isDestroyed()) return;
    toastShown = true;
    const p = toastPosition(toastWindows.length);
    win.setPosition(p.x, p.y);
    overlay.reveal(win, { inactive: true, focus: false, priority: overlay.PRIORITY.toast });
  };
  win.once('ready-to-show', revealToast);
  win.webContents.once('did-finish-load', revealToast);
  setTimeout(revealToast, 1200);
  toastWindows.push(win);
  win.on('closed', () => {
    overlay.unregister(win);
    const idx = toastWindows.indexOf(win);
    if (idx >= 0) toastWindows.splice(idx, 1);
    setTimeout(relayoutToasts, 30);
  });
  setTimeout(() => { if (!win.isDestroyed()) win.close(); }, TOAST_LIFE_MS);
}

function closeAllToasts() {
  while (toastWindows.length) {
    const w = toastWindows.pop();
    if (w && !w.isDestroyed()) w.close();
  }
}

function handleMessage(row) {
  if (!row || !Array.isArray(row.classroom_ids) || !row.classroom_ids.includes(config.classroomId)) return;
  const msgId = String(row.id || '');
  if (!msgId) return;
  // 撤回/删除：从列表中移除，不再播报
  if (row.deleted_at || row.status === 'recalled') {
    const idx = recent.findIndex(x => x.id === msgId);
    if (idx >= 0) { recent.splice(idx, 1); notifyMain(); }
    return;
  }
  // 已读回执会触发 UPDATE 广播，必须去重，否则会无限弹窗/写回执
  if (seenMessageIds.has(msgId)) return;
  // 待审核/定时未发布的消息不应提前播报
  if (row.status && row.status !== 'sent') return;
  seenMessageIds.add(msgId);
  const text = String(row.content || '').replace(/<[^>]+>/g, '').slice(0, 400);
  const entry = {
    id: row.id,
    sender: row.sender_name || '教师',
    content: text,
    priority: row.priority || 'normal',
    time: row.sent_at || row.created_at || new Date().toISOString(),
  };
  recent.unshift(entry);
  if (recent.length > 50) recent.length = 50;
  notifyMain();
  showNotify({ kind: 'message', ...entry, tts: row.tts_enabled !== false });
  // 已读回执
  api(config.serverUrl, '/rest/v1/messages?id=eq.' + encodeURIComponent(row.id), {
    method: 'PATCH', body: { read_by: Array.from(new Set([...(row.read_by || []), config.classroomId])) },
  }).catch(e => log('写入已读回执失败：' + e.message));
}

function handleAnnouncement(row) {
  if (!row || row.status !== 'published') return;
  const noticeId = String(row.id || '');
  if (!noticeId || seenAnnouncementIds.has(noticeId)) return;
  seenAnnouncementIds.add(noticeId);
  const entry = {
    id: row.id,
    sender: '学校公告',
    content: String(row.content || '').replace(/<[^>]+>/g, '').slice(0, 400),
    title: row.title || '系统公告',
    priority: 'critical',
    time: row.published_at || row.created_at || new Date().toISOString(),
  };
  recent.unshift(entry);
  if (recent.length > 50) recent.length = 50;
  notifyMain();
  showNotify({ kind: 'announcement', ...entry, title: entry.title, tts: true });
}

async function handleCommand(row) {
  if (!row || row.classroom_id !== config.classroomId) return;
  if (row.status !== 'pending') return;
  log('收到远程指令：' + row.command);
  if (row.command === 'restart') {
    try {
      await api(config.serverUrl, '/rest/v1/remote_commands?id=eq.' + encodeURIComponent(row.id), {
        method: 'PATCH', body: { status: 'success' },
      });
    } catch (_) { /* ignore */ }
    setTimeout(() => { app.relaunch(); quitApp(); }, 800);
  }
}

/* ------------------------------------------------------------------ */
/* 实时连接与心跳                                                       */
/* ------------------------------------------------------------------ */

function stopMonitor() {
  connected = false;
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (socket) { try { socket.close(); } catch (_) { /* ignore */ } socket = null; }
  notifyMain();
}

function startMonitor() {
  stopMonitor();
  if (!config.serverUrl || !config.classroomId) return;
  const wsUrl = normalizeBase(config.serverUrl).replace(/^http/, 'ws') + '/lan-ws';

  const connect = () => {
    let ws;
    try { ws = new WebSocket(wsUrl); }
    catch (e) { scheduleReconnect(e.message); return; }
    socket = ws;
    ws.on('open', () => {
      connected = true;
      log('实时通道已连接：' + wsUrl);
      ws.send(JSON.stringify({ type: 'subscribe', tables: ['messages', 'announcements', 'remote_commands', 'timetable', 'file_transfers', 'homework'] }));
      notifyMain();
      fetchFileTransfers();
      fetchHomework();
      heartbeat();
    });
    ws.on('message', raw => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
      if (msg.type !== 'change') return;
      if (msg.table === 'messages' && (msg.eventType === 'INSERT' || msg.eventType === 'UPDATE')) handleMessage(msg.new);
      if (msg.table === 'announcements' && (msg.eventType === 'INSERT' || msg.eventType === 'UPDATE')) handleAnnouncement(msg.new);
      if (msg.table === 'remote_commands' && msg.eventType === 'INSERT') handleCommand(msg.new);
      if (msg.table === 'timetable') fetchTimetable();
      if (msg.table === 'homework') fetchHomework();
      if (msg.table === 'file_transfers' && msg.eventType === 'INSERT') downloadFileTransfer(msg.new);
    });
    ws.on('close', () => { connected = false; notifyMain(); scheduleReconnect(); });
    ws.on('error', e => { connected = false; notifyMain(); scheduleReconnect(e.message); });
  };

  function scheduleReconnect(reason) {
    if (reconnectTimer) return;
    if (reason) log('连接异常：' + reason);
    reconnectTimer = setTimeout(() => { reconnectTimer = null; if (config.classroomId) connect(); }, 5000);
  }

  async function heartbeat() {
    try {
      await api(config.serverUrl, '/rest/v1/classrooms?id=eq.' + encodeURIComponent(config.classroomId), {
        method: 'PATCH',
        body: { is_online: true, last_heartbeat: new Date().toISOString() },
      });
    } catch (e) { log('心跳失败：' + e.message); }
  }
  heartbeatTimer = setInterval(heartbeat, 30000);
  connect();
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

ipcMain.handle('get-state', () => getState());
// 全屏播放兼容诊断：查看当前浮层置顶层级与活跃窗口（只读）
ipcMain.handle('get-overlay-state', () => overlay.getState());

// 读书声激励：主界面/托盘开关与状态查询
ipcMain.handle('toggle-reading', () => {
  if (!readingEngine) return { ok: false, enabled: false, message: '引擎未就绪' };
  const enabled = readingEngine.toggle();
  return { ok: true, enabled, state: readingEngine.getState() };
});
ipcMain.handle('get-reading-state', () => readingEngine ? readingEngine.getState() : { enabled: false, state: 'IDLE', threshold: 0, peak: 0 });

// 全屏激励台：只读会话状态、聚合排行与退出（退出只关闭本时段窗口）
ipcMain.handle('stage-ensure-capture', () => readingEngine ? readingEngine.ensureCapture() : { enabled: false });
ipcMain.handle('stage-get-session', () => readingEngine ? readingEngine.getStageSession() : null);
ipcMain.handle('stage-get-rankings', (_event, grain) => readingEngine ? readingEngine.getRankings(grain) : { items: [] });
ipcMain.handle('stage-exit', () => { if (readingEngine) readingEngine.dismissStage(); return { ok: true }; });
// 激励台标题栏窗口控制：最小化 / 最大化↔还原 / 关闭（按发送方窗口操作，避免多窗口串扰）
ipcMain.handle('stage-window', (event, action) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return { ok: false };
  const push = () => {
    try { if (!win.isDestroyed()) win.webContents.send('stage-window-state', { fullscreen: win.isFullScreen(), maximized: win.isMaximized() }); } catch (_) {}
  };
  try {
    if (action === 'minimize') {
      // 全屏无边框窗口在 Windows 上不能直接最小化，先退出全屏再最小化；
      // 同时取消 skipTaskbar，保证最小化后任务栏仍有按钮可点回。
      const wasFs = win.isFullScreen();
      if (readingEngine && readingEngine.noteStageMinimized) readingEngine.noteStageMinimized(wasFs);
      try { win.setSkipTaskbar(false); } catch (_) {}
      if (wasFs) {
        // setFullScreen(false) 是异步过渡：立刻 minimize 会被忽略（表现为按钮没反应）。
        // 等 leave-full-screen 后再最小化，并设兜底定时器避免事件丢失。
        let fired = false;
        const doMin = () => {
          if (fired) return;
          fired = true;
          try { win.removeListener('leave-full-screen', onLeave); } catch (_) {}
          try { if (!win.isDestroyed()) win.minimize(); } catch (_) {}
          refreshTray();
        };
        const onLeave = () => setTimeout(doMin, 60);
        win.once('leave-full-screen', onLeave);
        win.setFullScreen(false);
        setTimeout(doMin, 500);
      } else {
        win.minimize();
      }
      refreshTray();
      return { ok: true };
    }
    if (action === 'maximize') {
      if (win.isFullScreen() || win.isMaximized()) {
        // 还原为居中窗口（86% 工作区，上限 1600×920）
        if (win.isFullScreen()) win.setFullScreen(false);
        if (win.isMaximized()) win.unmaximize();
        const wa = screen.getPrimaryDisplay().workAreaSize;
        const w = Math.min(1600, Math.max(960, Math.round(wa.width * 0.86)));
        const h = Math.min(920, Math.max(600, Math.round(wa.height * 0.86)));
        win.setSize(w, h); win.center();
      } else {
        win.maximize();
      }
      push();
      return { ok: true };
    }
    if (action === 'close') {
      if (readingEngine) readingEngine.dismissStage(); else win.close();
      return { ok: true };
    }
  } catch (e) { return { ok: false, error: e.message }; }
  return { ok: false };
});
// 调试面板：数值级遥测 + 演示控制（演示不产生真实上报；增益调节已移除）
ipcMain.handle('stage-get-telemetry', () => readingEngine ? readingEngine.getTelemetry() : null);
ipcMain.handle('stage-toggle-demo', (_event, on) => readingEngine ? { active: readingEngine.toggleDemo(on) } : { active: false });

ipcMain.handle('pick-file-dir', async () => {
  const result = await dialog.showOpenDialog({
    title: '选择文件接收目录',
    properties: ['openDirectory', 'createDirectory'],
    defaultPath: currentFileDir(),
  });
  if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
  const dir = result.filePaths[0];
  const checked = checkFileDir(dir, true);
  if (!checked.ok) return { ok: false, message: checked.message };
  saveConfig({ fileDir: dir });
  return { ok: true, dir, message: checked.message };
});

ipcMain.handle('set-file-dir', async (_event, dir) => {
  const checked = checkFileDir(dir, true);
  if (!checked.ok) return { ok: false, message: checked.message };
  saveConfig({ fileDir: String(dir).trim() });
  return { ok: true, dir: currentFileDir(), message: checked.message };
});

ipcMain.handle('open-file-dir', async () => {
  const dir = currentFileDir();
  const checked = checkFileDir(dir, false);
  if (!checked.ok) return { ok: false, message: checked.message };
  return { ok: (await shell.openPath(dir)) === '', dir };
});

ipcMain.handle('open-received-file', async (_event, filePath) => {
  const target = String(filePath || '');
  if (!target || !fs.existsSync(target)) return { ok: false, message: '文件不存在或已被移动' };
  return { ok: (await shell.openPath(target)) === '' };
});

ipcMain.handle('retry-file', async (_event, id) => {
  try {
    const rows = await api(config.serverUrl, '/rest/v1/file_transfers', {
      query: { select: '*', id: 'eq.' + id },
    });
    if (!Array.isArray(rows) || !rows.length) return { ok: false, message: '服务端已无此文件记录' };
    await downloadFileTransfer(rows[0]);
    return { ok: true };
  } catch (e) { return { ok: false, message: e.message }; }
});

// 所有删除均为客户端本地操作：只改 config / 内存，绝不调用服务端 DELETE
ipcMain.handle('clear-file-history', () => clearLocalReceived());
ipcMain.handle('delete-received-file', (_event, id) => deleteLocalReceived(id));
ipcMain.handle('delete-recent', (_event, id) => deleteLocalRecent(id));
ipcMain.handle('clear-recent', () => clearLocalRecent());

ipcMain.handle('bind', async (_event, form) => {
  const base = normalizeBase(form.serverUrl);
  const token = String(form.token || '').trim();
  if (!token) return { ok: false, message: '请输入设备令牌' };
  try {
    // 探测服务端是否为本系统
    const health = await api(base, '/health');
    if (!health || !health.name) return { ok: false, message: '该地址不是教师喊话系统服务端' };
    const rows = await api(base, '/rest/v1/classrooms', { query: { 'device_token': 'eq.' + token, 'select': '*' } });
    if (!Array.isArray(rows) || rows.length === 0) {
      return { ok: false, message: '令牌无效，请在后台「教室管理」中核对设备令牌' };
    }
    const room = rows[0];
    saveConfig({ serverUrl: base, token, classroomId: room.id, classroomName: room.name });
    bindingEvent('bind-success', { serverUrl: base, classroomName: room.name, tokenTail: token.slice(-4) });
    if (setupWindow && !setupWindow.isDestroyed()) setupWindow.close();
    createMainWindow();
    startMonitor();
    return { ok: true, message: '绑定成功', classroomName: room.name };
  } catch (e) {
    return { ok: false, message: '连接失败：' + e.message };
  }
});

ipcMain.handle('unbind', () => {
  bindingEvent('unbind', {
    reason: '用户点击解绑设备', serverUrl: config.serverUrl,
    classroomName: config.classroomName, tokenTail: String(config.token).slice(-4),
  });
  stopMonitor();
  if (timetableTimer) { clearInterval(timetableTimer); timetableTimer = null; }
  if (homeworkDayTimer) { clearInterval(homeworkDayTimer); homeworkDayTimer = null; }
  timetableEntries = [];
  homeworkRows = [];
  homeworkPrimed = false;
  seenHomeworkIds.clear();
  seenFileToastIds.clear();
  closeAllToasts();
  closeTimetableWindow();
  closeSlideshowWindow();
  saveConfig({ serverUrl: '', token: '', classroomId: '', classroomName: '' });
  destroyMainWindow();
  createSetupWindow();
});

ipcMain.handle('rebind', () => {
  destroyMainWindow();
  createSetupWindow();
});

ipcMain.handle('get-timetable-config', () => ({
  visible: config.timetableVisible !== false,
  passthrough: config.timetablePassthrough !== false,
}));

ipcMain.handle('toggle-timetable', () => { toggleTimetable(); return config.timetableVisible !== false; });

ipcMain.handle('toggle-timetable-passthrough', () => {
  togglePassthrough();
  return config.timetablePassthrough !== false;
});

// 今日作业全屏幻灯片
ipcMain.handle('open-slideshow', () => { createSlideshowWindow(); return { ok: true }; });
ipcMain.handle('close-slideshow', () => { closeSlideshowWindow(); return { ok: true }; });
ipcMain.handle('get-slideshow-duration', () => ({
  duration: Number(config.slideshowDuration) || 15,
  loop: config.slideshowLoop !== false,
}));
ipcMain.handle('set-slideshow-duration', (_event, seconds) => {
  const n = Math.min(120, Math.max(3, Math.round(Number(seconds) || 15)));
  saveConfig({ slideshowDuration: n });
  pushSlideshowData();
  notifyMain();
  return { duration: n };
});
ipcMain.handle('set-slideshow-loop', (_event, loop) => {
  saveConfig({ slideshowLoop: !!loop });
  pushSlideshowData();
  return { loop: !!loop };
});

ipcMain.handle('close-notify', event => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) win.close();
});

// 右下角 toast 关闭：只关发送该请求的窗口
ipcMain.handle('close-toast', event => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) win.close();
});

// 语音播报结束：紧急/公告窗口自动退出；特急窗口保持显示。
ipcMain.on('hide-timetable', () => {
  saveConfig({ timetableVisible: false });
  closeTimetableWindow();
  refreshTray();
  notifyMain();
});

ipcMain.on('notify-speech-done', event => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return;
  if (win.notifyMode === 'urgent' || win.notifyMode === 'announcement') {
    setTimeout(() => { if (!win.isDestroyed()) win.close(); }, 500);
  }
});

/* ------------------------------------------------------------------ */
/* 生命周期                                                            */
/* ------------------------------------------------------------------ */

/** 读书声激励开关（托盘/主界面/IPC 共用），引擎未就绪时安全降级 */
function toggleReading() {
  if (!readingEngine) return false;
  const on = readingEngine.toggle();
  try { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('state', getState()); } catch (_) {}
  return on;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    // 再次启动客户端：若激励台只是被最小化/隐藏，优先把它还原出来
    if (readingEngine) {
      try {
        const st = readingEngine.getState();
        if (st.stageMinimized || st.stageOpen) { readingEngine.showStage(); return; }
      } catch (_) {}
    }
    // 重复启动（含开机自启时已有实例）：只恢复现有窗口，绝不新建窗口或第二个托盘图标
    createTray();
    if (mainWindow && !mainWindow.isDestroyed()) restoreMainWindow();
    else if (setupWindow && !setupWindow.isDestroyed()) {
      if (setupWindow.isMinimized()) setupWindow.restore();
      if (!setupWindow.isVisible()) setupWindow.show();
      setupWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // 麦克风权限：采集窗是隐藏窗口(show:false)，file:// 下 getUserMedia 默认会被拒，
    // 必须显式放行 media 权限，否则读取声压永远拿不到数据、波形不动。
    try {
      const { session } = require('electron');
      session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
        if (permission === 'media') return callback(true);
        callback(false);
      });
    } catch (e) { log('[读书声] 麦克风权限注册失败：' + e.message); }
    // 实例化读书声引擎：注入依赖，默认关闭；仅在用户显式开启时采集麦克风
    try {
      readingEngine = reading.createReadingEngine({
        BrowserWindow, ipcMain, RENDERER,
        getConfig: () => config,
        api,
        log,
        onStateChange: state => {
          try { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('state', state); } catch (_) {}
          try { refreshTray(); } catch (_) {}
        },
      });
      // 时段轮询常驻：命中级长设置的读书时段即自动开窗；未命中不会采集麦克风
      readingEngine.startScheduler();
    } catch (e) { log('[读书声] 引擎初始化失败：' + e.message); }
    applyAutoStart();   // 先确定开机自启状态，托盘菜单才能显示正确的勾选项
    createTray();
    bindingEvent('app-start', {
      bound: !!(config.serverUrl && config.classroomId),
      serverUrl: config.serverUrl, classroomName: config.classroomName,
      tokenTail: String(config.token).slice(-4),
    });
    if (config.serverUrl && config.classroomId) {
      createMainWindow();
      startMonitor();
      fetchTimetable();
      fetchHomework();
      startHomeworkDayWatch();
      if (config.timetableVisible !== false) createTimetableWindow();
      timetableTimer = setInterval(fetchTimetable, 5 * 60 * 1000);
    } else {
      createSetupWindow();
    }
  });

  app.on('window-all-closed', () => {
    // 主窗口隐藏/解绑后可能一个窗口都没有，但进程与托盘必须常驻后台；
    // 只有「彻底退出」(quitApp) 才结束进程。createTray 幂等，不会多出图标。
    if (!isQuitting) createTray();
  });

  // 退出前统一清理：释放麦克风、托盘图标与后台任务，并放行 close 拦截（幂等）
  app.on('before-quit', () => {
    isQuitting = true;
    cleanupBackground();
  });
}
