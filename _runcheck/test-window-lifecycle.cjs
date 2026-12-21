'use strict';
/* 客户端「关闭隐藏 / 单托盘 / 恢复 / 彻底退出 / 开机自启」状态机隔离验证
   mock electron 与 ws，不启动真实窗口、不写用户真实配置、不改注册表 */
const Module = require('module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tbs-lifecycle-'));
const wins = [];
const trays = [];
const appHandlers = {};
const ipcHandlers = {};
let menuTemplate = null;
let quitCalls = 0, exitCalls = 0, relaunchCalls = 0;
const login = { openAtLogin: false };
let disposed = 0;

class FakeWindow {
  constructor(opts) {
    this.opts = opts || {}; this.handlers = {};
    this._destroyed = false; this._visible = true; this._minimized = false;
    wins.push(this);
  }
  loadFile() {}
  on(ev, fn) { this.handlers[ev] = fn; }
  once(ev, fn) { this.handlers[ev] = fn; }
  isDestroyed() { return this._destroyed; }
  isVisible() { return this._visible; }
  isMinimized() { return this._minimized; }
  hide() { this._visible = false; }
  show() { this._visible = true; }
  focus() { this._focused = true; }
  restore() { this._minimized = false; }
  setFullScreen() {}
  close() {
    const e = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    if (this.handlers.close) this.handlers.close(e);
    if (!e.defaultPrevented) { this._destroyed = true; if (this.handlers.closed) this.handlers.closed(); }
  }
  destroy() { this._destroyed = true; if (this.handlers.closed) this.handlers.closed(); }
  webContents = { once() {}, send() {}, executeJavaScript() { return Promise.resolve(''); } };
}
class FakeTray {
  constructor() { this._destroyed = false; this.handlers = {}; trays.push(this); }
  isDestroyed() { return this._destroyed; }
  setToolTip() {}
  setContextMenu(m) { this.menu = m; }
  on(ev, fn) { this.handlers[ev] = fn; }
  destroy() { this._destroyed = true; }
}
const electronMock = {
  app: {
    getPath: () => TMP, getName: () => '教师喊话系统客户端',
    commandLine: { appendSwitch() {} },
    requestSingleInstanceLock: () => true,
    on: (n, fn) => { appHandlers[n] = fn; },
    whenReady: () => Promise.resolve(),
    setLoginItemSettings: (s) => { login.openAtLogin = !!s.openAtLogin; },
    getLoginItemSettings: () => ({ openAtLogin: login.openAtLogin }),
    quit: () => { quitCalls++; }, exit: () => { exitCalls++; },
    relaunch: () => { relaunchCalls++; },
  },
  BrowserWindow: FakeWindow, Tray: FakeTray,
  Menu: { buildFromTemplate: (t) => { menuTemplate = t; return { items: t }; } },
  nativeImage: { createFromPath: () => ({}), createEmpty: () => ({}) },
  ipcMain: { handle: (n, fn) => { ipcHandlers[n] = fn; }, on() {} },
  screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }) },
  shell: { openPath() {} }, dialog: { showOpenDialog: async () => ({ canceled: true }) },
  session: { defaultSession: { setPermissionRequestHandler() {} } },
};
const readingMock = {
  createReadingEngine: () => ({
    isEnabled: () => false, getState: () => ({}), startScheduler() {}, showStage() {},
    dispose() { disposed++; }, getTelemetry: () => null,
  }),
};

const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'electron') return electronMock;
  if (request === 'ws') return class FakeWS {};
  if (request === 'electron' || /reading\.js$/.test(request)) return readingMock;
  if (/[\\/]reading\.js$/.test(request)) return readingMock;
  if (request === './reading.js') return readingMock;
  return origLoad.apply(this, arguments);
};

require('F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/src/main.js');

const results = [];
function check(name, cond, extra) {
  results.push({ name, pass: !!cond, extra: extra || '' });
  console.log((cond ? '[PASS] ' : '[FAIL] ') + name + (extra ? '  ' + extra : ''));
}
const menuItem = (label) => menuTemplate && menuTemplate.find(i => i.label === label);
const click = (label) => { const it = menuItem(label); if (it && it.click) it.click(); return !!it; };

setImmediate(() => {
  // 1. 启动：单托盘、开机自启已开启、菜单项齐全
  check('启动仅创建 1 个托盘图标', trays.length === 1, 'trays=' + trays.length);
  check('首次启动写入开机自启', login.openAtLogin === true);
  check('菜单含「恢复主界面」', !!menuItem('恢复主界面'));
  check('菜单含「彻底退出」', !!menuItem('彻底退出'));
  check('菜单含「开机自动启动」勾选项', !!menuItem('开机自动启动') && menuItem('开机自动启动').type === 'checkbox');

  // 2. 托盘「恢复主界面」创建主窗口（当前只有 setup 窗口）
  const before = wins.length;
  click('恢复主界面');
  check('恢复主界面创建主窗口且只增 1 个', wins.length === before + 1, 'wins=' + wins.length);
  const main = wins[wins.length - 1];
  check('恢复后无多余托盘', trays.length === 1);

  // 3. 点击关闭 → 隐藏而非销毁，进程/托盘常驻
  main.close();
  check('点击关闭后主窗口被隐藏', main.isVisible() === false && !main.isDestroyed());
  check('关闭不结束进程', quitCalls === 0 && exitCalls === 0);
  check('关闭后托盘仍为 1 个', trays.length === 1 && !trays[0].isDestroyed());

  // 4. 重复关闭幂等
  main.close();
  check('重复关闭幂等（仍隐藏、仍存活）', main.isVisible() === false && !main.isDestroyed());

  // 5. 恢复窗口：不新建窗口/托盘
  const n1 = wins.length, t1 = trays.length;
  click('恢复主界面');
  check('恢复后主窗口重新显示', main.isVisible() === true);
  check('恢复不创建多余窗口', wins.length === n1);
  check('恢复不创建多余托盘图标', trays.length === t1);

  // 6. window-all-closed 不结束进程（后台常驻）
  if (appHandlers['window-all-closed']) appHandlers['window-all-closed']();
  check('无窗口时进程不退出', quitCalls === 0);
  check('无窗口时托盘仍唯一', trays.length === 1 && !trays[0].isDestroyed());

  // 7. second-instance（自启时已有实例）只恢复，不新建窗口/托盘
  const n2 = wins.length, t2 = trays.length;
  if (appHandlers['second-instance']) appHandlers['second-instance']();
  check('重复启动不新建窗口', wins.length === n2);
  check('重复启动不新建托盘', trays.length === t2);

  // 8. 彻底退出：清理托盘、放行 close、结束进程、幂等
  click('彻底退出');
  check('彻底退出调用 app.quit', quitCalls === 1, 'quitCalls=' + quitCalls);
  check('彻底退出释放托盘图标', trays[0].isDestroyed() === true);
  check('彻底退出销毁主窗口（无残留窗口）', main.isDestroyed() === true);
  check('彻底退出释放读书声引擎', disposed >= 1, 'disposed=' + disposed);
  click('彻底退出');
  check('重复点击退出幂等', quitCalls === 1);

  // 9. 自启开关可切换并持久化
  const cb = menuItem('开机自动启动');
  if (cb && cb.click) cb.click();
  check('托盘可关闭开机自启', login.openAtLogin === false);
  const cfg = JSON.parse(fs.readFileSync(path.join(TMP, 'teacher-shout-client-config.json'), 'utf8'));
  check('自启选择已写入配置', cfg.autoStartConfigured === true && cfg.autoStartEnabled === false);

  const failed = results.filter(r => !r.pass);
  console.log('\n[汇总] ' + (results.length - failed.length) + '/' + results.length + ' 通过');
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
  process.exit(failed.length ? 1 : 0);
});
