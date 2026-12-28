'use strict';
/* 全屏播放兼容的浮层窗口置顶管理（Windows 一体机）
 *
 * 问题：PPT 放映 / 视频全屏播放窗口通常是 topmost，客户端仅用默认 alwaysOnTop('floating')
 * 层级会被压在下面；同时 Electron 的 setFullScreen(true) 会触发系统全屏过渡与外部全屏互斥，
 * 表现为消息/文件/作业弹窗「弹不出来或被遮挡」。
 *
 * 策略：
 * 1. 统一提升到 Electron 最高置顶层 'screen-saver'（高于普通 topmost 全屏窗口）；
 * 2. 用手动 bounds 覆盖整屏替代 setFullScreen(true)，不触发系统全屏切换；
 * 3. 显示后短时重排 + 低频周期刷新，覆盖进入/退出全屏、PPT↔视频切换造成的 Z 序重排；
 * 4. 默认 showInactive，不抢前台焦点，不中断/暂停外部播放；弹窗关闭只关自己，
 *    外部全屏播放窗口保持原状，播放状态自然延续。
 */
const { screen } = require('electron');

const OVERLAY_LEVEL = 'screen-saver';
const REFRESH_MS = 1200;
const BOOST_DELAYS = [60, 260];
const DEFAULT_PRIORITY = 20;
const PRIORITY = Object.freeze({
  toast: 10,
  timetable: 20,
  slideshow: 30,
  reward: 35,
  notify: 40,
});

const overlays = new Set();
let refreshTimer = null;
let metricsListener = null;

function alive(win) {
  return !!(win && typeof win.isDestroyed === 'function' && !win.isDestroyed());
}

/** 提升窗口到最高置顶层；reorder=true 时先降后升，强制重排 Windows Z 序 */
function lift(win, reorder = false) {
  if (!alive(win)) return false;
  try {
    if (reorder) win.setAlwaysOnTop(false);
    win.setAlwaysOnTop(true, OVERLAY_LEVEL);
    return true;
  } catch (_) { return false; }
}

/** 用手动 bounds 覆盖整屏，避免 Electron 全屏过渡与外部全屏窗口互斥 */
function coverDisplay(win, display) {
  if (!alive(win)) return;
  try {
    const d = display || (screen && typeof screen.getPrimaryDisplay === 'function' ? screen.getPrimaryDisplay() : null);
    const b = d && (d.bounds || d.workArea);
    if (!b) return;
    win.setFullScreen(false);
    win.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height }, true);
  } catch (_) {}
}

/** 按优先级从低到高刷新所有活跃浮层，保证通知始终压在 toast/课表之上 */
function refreshAll(reorder = false) {
  const list = [];
  for (const entry of Array.from(overlays)) {
    if (!alive(entry.win)) overlays.delete(entry);
    else list.push(entry);
  }
  list.sort((a, b) => a.priority - b.priority);
  for (const entry of list) lift(entry.win, reorder);
  if (!overlays.size) stopRefresh();
  return list.length;
}

function startRefresh() {
  if (refreshTimer) return;
  refreshTimer = setInterval(() => refreshAll(false), REFRESH_MS);
  if (refreshTimer.unref) refreshTimer.unref();
  if (!metricsListener && screen && typeof screen.on === 'function') {
    metricsListener = () => refreshAll(false);
    screen.on('display-metrics-changed', metricsListener);
  }
}

function stopRefresh() {
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  if (metricsListener && screen && typeof screen.removeListener === 'function') {
    screen.removeListener('display-metrics-changed', metricsListener);
    metricsListener = null;
  }
}

/** 常驻浮层（课表栏等）注册置顶保护 */
function register(win, opts = {}) {
  if (!alive(win)) return;
  const priority = Number.isFinite(opts.priority) ? opts.priority : DEFAULT_PRIORITY;
  for (const entry of overlays) {
    if (entry.win === win) {
      entry.priority = priority;
      entry.inactive = !!opts.inactive;
      return;
    }
  }
  overlays.add({ win, priority, inactive: !!opts.inactive });
  lift(win, true);
  startRefresh();
}

/** 显示浮层：置顶 → 显示（默认不抢焦点）→ 短时补刷；coverDisplay 用手动全屏 */
function reveal(win, opts = {}) {
  if (!alive(win)) return false;
  const inactive = opts.inactive !== false;
  const focus = opts.focus === true;
  try {
    if (opts.coverDisplay) coverDisplay(win, opts.display);
    lift(win, true);
    if (inactive && typeof win.showInactive === 'function') win.showInactive();
    else win.show();
    if (focus) win.focus();
    register(win, { priority: opts.priority, inactive });
    // 外部全屏窗口切入/切出或 PPT↔视频切换时会重排 Z 序，短时补刷保证稳定在最上层
    for (const ms of BOOST_DELAYS) {
      setTimeout(() => refreshAll(ms === BOOST_DELAYS[BOOST_DELAYS.length - 1]), ms);
    }
    return true;
  } catch (_) { return false; }
}

function unregister(win) {
  for (const entry of Array.from(overlays)) if (entry.win === win) overlays.delete(entry);
  if (!overlays.size) stopRefresh();
}

function clear() {
  overlays.clear();
  stopRefresh();
}

function getState() {
  const list = Array.from(overlays)
    .filter(entry => alive(entry.win))
    .sort((a, b) => a.priority - b.priority);
  return {
    level: OVERLAY_LEVEL,
    active: list.length,
    windows: list.map(entry => ({
      title: typeof entry.win.getTitle === 'function' ? entry.win.getTitle() : '',
      priority: entry.priority,
      visible: typeof entry.win.isVisible === 'function' ? entry.win.isVisible() : null,
      alwaysOnTop: typeof entry.win.isAlwaysOnTop === 'function' ? entry.win.isAlwaysOnTop() : null,
      inactive: entry.inactive,
    })),
  };
}

module.exports = {
  OVERLAY_LEVEL,
  PRIORITY,
  lift,
  coverDisplay,
  register,
  reveal,
  unregister,
  clear,
  refreshAll,
  getState,
};
