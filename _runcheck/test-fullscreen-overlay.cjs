'use strict';
/* 一体机客户端「PPT/视频全屏播放期间弹窗可见与播放状态保持」隔离验证
 * mock electron / ws / fetch，不启动真实窗口、不写用户真实配置、不触碰外部程序 */
const Module = require('module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tbs-overlay-'));
const wins = [];
const trays = [];
const appHandlers = {};
const ipcHandlers = {};
const screenHandlers = {};
const sockets = [];
let menuTemplate = null;
let quitCalls = 0;
let activeFetchCalls = [];

class FakeWindow {
  constructor(opts) {
    this.opts = opts || {};
    this.handlers = {};
    this._destroyed = false;
    this._visible = opts.show !== false;
    this._minimized = false;
    this._fullscreen = !!opts.fullscreen;
    this._maximized = false;
    this._alwaysOnTop = !!opts.alwaysOnTop;
    this._level = opts.alwaysOnTop ? 'floating' : null;
    this._focusable = opts.focusable !== false;
    this._bounds = {
      x: Number(opts.x) || 0, y: Number(opts.y) || 0,
      width: Number(opts.width) || 800, height: Number(opts.height) || 600,
    };
    this._title = opts.title || '';
    this.shownInactive = 0;
    this.shown = 0;
    this.focused = 0;
    this.liftCalls = [];
    wins.push(this);
  }
  loadFile() {
    setImmediate(() => {
      if (this._destroyed) return;
      this.emit('ready-to-show');
      this.webContents.emit('did-finish-load');
    });
  }
  on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); }
  once(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); }
  emit(ev, arg) { (this.handlers[ev] || []).forEach(fn => fn(arg)); }
  isDestroyed() { return this._destroyed; }
  isVisible() { return this._visible; }
  isMinimized() { return this._minimized; }
  isFullScreen() { return this._fullscreen; }
  isMaximized() { return this._maximized; }
  isAlwaysOnTop() { return this._alwaysOnTop; }
  getTitle() { return this._title; }
  getBounds() { return Object.assign({}, this._bounds); }
  setBounds(b) { Object.assign(this._bounds, b); }
  setPosition(x, y) { this._bounds.x = x; this._bounds.y = y; }
  setSize(w, h) { this._bounds.width = w; this._bounds.height = h; }
  center() {}
  setFullScreen(v) { this._fullscreen = !!v; }
  setAlwaysOnTop(v, level) {
    this._alwaysOnTop = !!v;
    this._level = v ? (level || 'floating') : null;
    this.liftCalls.push({ v: !!v, level: this._level });
  }
  setFocusable(v) { this._focusable = !!v; }
  setIgnoreMouseEvents() {}
  setSkipTaskbar() {}
  show() { this._visible = true; this.shown++; }
  showInactive() { this._visible = true; this.shownInactive++; }
  hide() { this._visible = false; }
  focus() { this.focused++; }
  minimize() { this._minimized = true; }
  restore() { this._minimized = false; }
  maximize() { this._maximized = true; }
  unmaximize() { this._maximized = false; }
  close() {
    const e = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    this.emit('close', e);
    if (!e.defaultPrevented) {
      this._destroyed = true;
      this.emit('closed');
    }
  }
  destroy() { this._destroyed = true; this.emit('closed'); }
  webContents = {
    handlers: {},
    once(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); },
    on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); },
    emit(ev, arg) { (this.handlers[ev] || []).forEach(fn => fn(arg)); },
    send() {},
    executeJavaScript() { return Promise.resolve(''); },
  };
}
class FakeTray {
  constructor() { this._destroyed = false; this.handlers = {}; trays.push(this); }
  isDestroyed() { return this._destroyed; }
  setToolTip() {}
  setContextMenu(m) { this.menu = m; }
  on(ev, fn) { this.handlers[ev] = fn; }
  destroy() { this._destroyed = true; }
}
class FakeWS {
  constructor(url) {
    this.url = url;
    this.handlers = {};
    sockets.push(this);
  }
  on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); }
  emit(ev, arg) { (this.handlers[ev] || []).forEach(fn => fn(arg)); }
  send() {}
  close() {}
}
const DISPLAY = { bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
const electronMock = {
  app: {
    getPath: () => TMP, getName: () => '教师喊话系统客户端',
    commandLine: { appendSwitch() {} },
    requestSingleInstanceLock: () => true,
    on: (n, fn) => { appHandlers[n] = fn; },
    whenReady: () => Promise.resolve(),
    setLoginItemSettings() {},
    getLoginItemSettings: () => ({ openAtLogin: true }),
    quit: () => { quitCalls++; }, exit() {}, relaunch() {}, focus() {},
  },
  BrowserWindow: FakeWindow, Tray: FakeTray,
  Menu: { buildFromTemplate: (t) => { menuTemplate = t; return { items: t }; } },
  nativeImage: { createFromPath: () => ({}), createEmpty: () => ({}) },
  ipcMain: { handle: (n, fn) => { ipcHandlers[n] = fn; }, on() {} },
  screen: {
    getPrimaryDisplay: () => DISPLAY,
    on: (ev, fn) => { screenHandlers[ev] = fn; },
    removeListener: (ev) => { delete screenHandlers[ev]; },
  },
  shell: { openPath: async () => '' },
  dialog: { showOpenDialog: async () => ({ canceled: true }) },
  session: { defaultSession: { setPermissionRequestHandler() {} } },
};
const readingMock = {
  createReadingEngine: () => ({
    isEnabled: () => false, getState: () => ({}), startScheduler() {}, showStage() {},
    dispose() {}, getTelemetry: () => null,
  }),
};

const origLoad = Module._load;
Module._load = function (request) {
  if (request === 'electron') return electronMock;
  if (request === 'ws') return FakeWS;
  if (request === './reading.js') return readingMock;
  return origLoad.apply(this, arguments);
};

// mock fetch：服务端基础接口 + 文件下载（返回小 PNG 占位字节）
const FILE_ID = 'ft-overlay-1';
const FILE_BYTES = Buffer.from('89504e470d0a1a0a', 'hex');
global.fetch = async (url, options = {}) => {
  activeFetchCalls.push({ url, method: options.method || 'GET' });
  const u = String(url);
  const json = (data, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(data) });
  if (u.endsWith('/health')) return json({ name: '教师喊话系统' });
  if (u.includes('/rest/v1/classrooms')) return json([{ id: 'c1', name: '测试教室', device_token: 'tok' }]);
  if (u.includes('/rest/v1/file_transfers')) return json([{
    id: FILE_ID, file_name: '课件.pptx', file_size: FILE_BYTES.length,
    sender_name: '张老师', status: 'sent', classroom_ids: ['c1'], storage_path: 'files/课件.pptx',
  }]);
  if (u.includes('/storage/v1/object/public/files/')) {
    return { ok: true, status: 200, arrayBuffer: async () => FILE_BYTES.buffer.slice(FILE_BYTES.byteOffset, FILE_BYTES.byteOffset + FILE_BYTES.byteLength) };
  }
  if (u.includes('/rest/v1/homework')) return json([{
    id: 'hw-overlay-1', subject: '语文', teacher_name: '李老师',
    content: '请朗读第 3 课', receive_date: todayLocal(), status: 'sent', classroom_ids: ['c1'],
  }]);
  return json([]);
};
function todayLocal() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// 预置已绑定配置，使 whenReady 直接创建主窗口并启动监控
fs.writeFileSync(path.join(TMP, 'teacher-shout-client-config.json'), JSON.stringify({
  serverUrl: 'http://127.0.0.1:8080', token: 'tok', classroomId: 'c1', classroomName: '测试教室',
  fileDir: path.join(TMP, 'recv'), timetableVisible: true, timetablePassthrough: true,
  autoStartConfigured: true, autoStartEnabled: false,
}), 'utf8');

require('F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/src/main.js');
const overlay = require('F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/src/window-lift');

const results = [];
function check(name, cond, extra) {
  results.push({ name, pass: !!cond, extra: extra || '' });
  console.log((cond ? '[PASS] ' : '[FAIL] ') + name + (extra ? '  ' + extra : ''));
}
const isLifted = w => !!w && !w.isDestroyed() && w.isAlwaysOnTop() && w.liftCalls.some(c => c.v && c.level === 'screen-saver');
const emitWs = (table, eventType, row) => {
  sockets[0].emit('message', JSON.stringify({ type: 'change', table, eventType, new: row }));
};

setImmediate(async () => {
  // 启动建立实时连接
  if (sockets.length) sockets[0].emit('open');
  await new Promise(r => setImmediate(r));

  // 模拟已存在的外部 PPT 全屏窗口（普通 topmost，即无 screen-saver 层级）
  const ppt = new FakeWindow({ title: 'PPT 全屏放映', fullscreen: true, alwaysOnTop: true, show: true });
  const pptBefore = { destroyed: ppt.isDestroyed(), fullscreen: ppt.isFullScreen(), visible: ppt.isVisible(), minimized: ppt.isMinimized(), lifts: ppt.liftCalls.length };

  // 1. 发送信息 → 全屏通知窗弹出并置顶，不抢焦点
  emitWs('messages', 'INSERT', {
    id: 'm-1', content: '请各班做好课前准备', sender_name: '教务处',
    priority: 'urgent', status: 'sent', classroom_ids: ['c1'], tts_enabled: false,
  });
  await new Promise(r => setTimeout(r, 30));
  const notify = wins.find(w => !w.opts.frame && w.opts.fullscreen === false && w.opts.skipTaskbar && w.shownInactive > 0 && w.opts.backgroundColor === '#0c0b0a');
  check('发送消息：通知窗弹出', !!notify && notify.isVisible());
  check('发送消息：通知窗位于 screen-saver 最高置顶层', !!notify && isLifted(notify), notify && notify._level);
  check('发送消息：手动 bounds 覆盖整屏（非 Electron fullscreen）', !!notify && !notify.isFullScreen() && notify.getBounds().width === 1920 && notify.getBounds().height === 1080);
  check('发送消息：不抢前台焦点（showInactive 且未 focus）', !!notify && notify.shownInactive > 0 && notify.focused === 0);

  // 2. 发送文件 → 右下角文件提醒弹窗置顶、不抢焦点
  emitWs('file_transfers', 'INSERT', {
    id: FILE_ID, file_name: '课件.pptx', file_size: FILE_BYTES.length,
    sender_name: '张老师', status: 'sent', classroom_ids: ['c1'], storage_path: 'files/课件.pptx',
  });
  await new Promise(r => setTimeout(r, 60));
  const fileToast = wins.find(w => w.opts.width === 344 && w.opts.height === 122 && w._title === '' && w.shownInactive > 0 && w.opts.transparent);
  check('发送文件：文件提醒弹窗可见', !!fileToast && fileToast.isVisible());
  check('发送文件：提醒窗位于 screen-saver 最高置顶层', !!fileToast && isLifted(fileToast));
  check('发送文件：提醒窗不抢焦点', !!fileToast && fileToast.focused === 0 && fileToast.shownInactive > 0);

  // 3. 发送作业 → 作业提醒弹窗置顶
  emitWs('homework', 'INSERT', {});
  await new Promise(r => setTimeout(r, 60));
  const overlaysNow = overlay.getState().windows;
  check('发送作业：浮层管理已注册通知与提醒窗', overlaysNow.length >= 2, 'count=' + overlaysNow.length);
  check('浮层优先级：通知高于文件/作业提醒', overlaysNow.length >= 2 && overlaysNow[overlaysNow.length - 1].priority === 40);

  // 4. 今日作业全屏幻灯片：手动全屏 + 最高置顶
  await ipcHandlers['open-slideshow']();
  await new Promise(r => setTimeout(r, 40));
  const slideshow = wins.find(w => w._title === '今日作业 · 全屏播放');
  check('全屏幻灯片：窗口可见并覆盖整屏', !!slideshow && slideshow.isVisible() && !slideshow.isFullScreen() && slideshow.getBounds().width === 1920);
  check('全屏幻灯片：位于 screen-saver 最高置顶层', !!slideshow && isLifted(slideshow));

  // 5. 外部全屏切换：PPT → 视频；周期刷新/display-metrics-changed 后浮层仍在最上层
  ppt.close();
  const video = new FakeWindow({ title: '视频全屏播放', fullscreen: true, alwaysOnTop: true, show: true });
  overlay.refreshAll(true);
  if (screenHandlers['display-metrics-changed']) screenHandlers['display-metrics-changed']();
  check('PPT→视频切换：通知仍置顶可见', isLifted(notify) && notify.isVisible());
  check('PPT→视频切换：提醒窗仍置顶可见', isLifted(fileToast) && fileToast.isVisible());
  check('PPT→视频切换：幻灯片仍置顶可见', isLifted(slideshow) && slideshow.isVisible());

  // 6. 退出全屏再进入全屏（模拟外部窗口状态切换）
  video.setFullScreen(false);
  overlay.refreshAll(false);
  video.setFullScreen(true);
  overlay.refreshAll(true);
  check('退出/重进全屏：所有浮层仍保持最高置顶',
    [notify, fileToast, slideshow].every(w => isLifted(w) && w.isVisible()));

  // 7. 关闭弹窗后外部播放状态保持（不最小化、不退出全屏、不销毁）
  notify.close();
  fileToast.close();
  await ipcHandlers['close-slideshow']();
  await new Promise(r => setTimeout(r, 30));
  check('弹窗关闭后：视频全屏窗口未被销毁', !video.isDestroyed());
  check('弹窗关闭后：视频仍保持全屏', video.isFullScreen() === true);
  check('弹窗关闭后：视频仍可见且未最小化', video.isVisible() && !video.isMinimized());
  check('弹窗关闭后：外部窗口未被客户端改动层级', video.liftCalls.length === 0);
  const aliveTitles = overlay.getState().windows.map(w => w.title);
  check('已关闭弹窗全部从浮层管理注销',
    !aliveTitles.includes('今日作业 · 全屏播放') && overlay.getState().windows.every(w => w.priority !== 40));

  // 8. 诊断 IPC 可用且只读；全部浮层关闭后定时器自动释放
  const diag = await ipcHandlers['get-overlay-state']();
  check('诊断 IPC 返回层级与活跃数', diag.level === 'screen-saver' && diag.active === overlay.getState().active);
  overlay.clear();
  check('所有浮层清理后：置顶刷新定时器停止', overlay.getState().active === 0 && screenHandlers['display-metrics-changed'] === undefined);

  // 9. 进程状态正常
  check('全程未触发客户端退出', quitCalls === 0);

  const failed = results.filter(r => !r.pass);
  console.log('\n[汇总] ' + (results.length - failed.length) + '/' + results.length + ' 通过');
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
  process.exit(failed.length ? 1 : 0);
});
