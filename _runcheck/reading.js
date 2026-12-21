'use strict';
/**
 * 客户端 · 读书声激励与全屏激励台（集成模块）
 *
 * 职责：
 *   1. 隐藏采集窗逐帧接收 dBFS 数值（不接触 PCM，不落盘音频）；
 *   2. 状态机 IDLE → WARMING → REWARD → COOLDOWN 规则闭合判定；
 *   3. 达标后经隐私白名单上报，并向激励台发送奖励信号；
 *   4. 轮询服务端「当前读书时段」：时段内自动开启全屏激励台 + 启动采集；
 *   5. 激励台展示本年级各班日/周/月排行（服务端聚合，仅指标）。
 *
 * 隐私红线：本模块从不读取音频样本；报告字段由 privacy/report-builder 白名单收口。
 */

const path = require('node:path');
const audioFrame = require('./privacy/audio-frame.cjs');
const reportBuilder = require('./privacy/report-builder.cjs');
const privacyCfg = require('./privacy/privacy-config.json');

const IDLE = 'IDLE', WARMING = 'WARMING', REWARD = 'REWARD', COOLDOWN = 'COOLDOWN';
const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

function createReadingEngine(deps) {
  // deps: { BrowserWindow, ipcMain, RENDERER, getConfig, api, log, onStateChange }
  const { BrowserWindow, ipcMain, RENDERER, getConfig, api, log, onStateChange } = deps;

  let captureWindow = null;
  let rewardWindow = null;
  let stageWindow = null;
  let enabled = false;          // 采集实际是否在跑（手动或自动）
  let manualEnabled = false;    // 老师显式开启
  let autoActive = false;       // 当前处于自动读书时段
  let schedule = null;
  let state = IDLE;
  let rules = null;
  let warmStart = 0;
  let lastRewardAt = 0;
  let sessionKey = '';
  let rewardsThisSession = 0;
  let frameHandler = null;
  let loadingRules = null;
  let scheduler = null;
  let dismissedWindowKey = '';
  const frameWindow = audioFrame.createWindow(1000);

  function now() { return Date.now(); }
  function cfg() { return getConfig() || {}; }
  function safeLog(msg) { try { log('[读书声] ' + msg); } catch (_) {} }
  function notifyState() { try { if (onStateChange) onStateChange(getState()); } catch (_) {} }

  /** dBFS → 相对分贝。Q1 未定标，CAL 可用 config.readingCal 覆盖。 */
  function relativeDb(dbfs) {
    const cal = Number(cfg().readingCal);
    const CAL = isFinite(cal) ? cal : 34;
    return !isFinite(dbfs) ? 0 : Math.max(0, Math.round((dbfs + CAL) * 10) / 10);
  }

  function setState(next) {
    if (state === next) return;
    const prev = state;
    state = next;
    safeLog('状态 ' + prev + ' → ' + next);
    if (next === IDLE) frameWindow.clear();
    notifyState();
  }

  function localDefaultRule() {
    return {
      id: 'local', scope: 'school', grade: '', threshold_db: 60, hold_seconds: 5,
      window_seconds: 30, frame_ratio: 0.6, cooldown_seconds: 10,
      max_rewards_per_session: 5, active_windows: '', time_windows: '[]',
    };
  }
  function isoDay(d) { return (d.getDay() + 6) % 7 + 1; }
  function toMin(s) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
  }
  function parseWindows(rawRule) {
    if (!rawRule) return [];
    let list = [];
    try {
      const v = rawRule.time_windows;
      list = typeof v === 'string' ? JSON.parse(v || '[]') : (Array.isArray(v) ? v : []);
    } catch (_) { list = []; }
    if (!list.length && rawRule.active_windows) {
      list = String(rawRule.active_windows).split(',').map((seg, i) => {
        const m = String(seg).trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
        if (!m) return null;
        const p = n => String(Number(n)).padStart(2, '0');
        return { id: 'legacy_' + i, days: [1, 2, 3, 4, 5], start: p(m[1]) + ':' + m[2], end: p(m[3]) + ':' + m[4], autoStage: true, enabled: true };
      });
    }
    return list.filter(w => w && w.enabled !== false && Array.isArray(w.days) && w.days.length && toMin(w.start) >= 0 && toMin(w.end) >= 0)
      .map((w, i) => ({
        id: String(w.id || ('w' + i)),
        days: w.days.map(Number).filter(d => d >= 1 && d <= 7),
        start: w.start, end: w.end,
        autoStage: w.autoStage !== false, enabled: true,
        label: '周' + w.days.map(d => WEEK_LABELS[d % 7]).join('') + ' ' + w.start + '–' + w.end,
      }));
  }
  function windowContains(w, d) {
    if (w.days.indexOf(isoDay(d)) === -1) return false;
    const mins = d.getHours() * 60 + d.getMinutes();
    const s = toMin(w.start), e = toMin(w.end);
    if (e > s) return mins >= s && mins < e;
    if (e < s) return mins >= s || mins < e;
    return false;
  }
  function fallbackSchedule() {
    const d = new Date();
    const windows = parseWindows(rules).filter(w => w.autoStage);
    const current = windows.find(w => windowContains(w, d)) || null;
    return {
      grade: cfg().readingGrade || '', serverTime: d.toISOString(),
      inWindow: !!current, currentWindow: current, nextWindow: windows.find(w => !current && w.autoStage) || null,
      minutesLeft: current ? Math.max(0, toMin(current.end) - (d.getHours() * 60 + d.getMinutes())) : 0,
      rule: rules,
    };
  }
  function windowKey(w, s) {
    if (!w) return '';
    const day = (s && s.serverTime ? new Date(s.serverTime).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
    return day + '|' + w.id + '|' + w.start + '|' + w.end;
  }

  /** 服务端为读书时段与规则的唯一事实来源；失败时用本地规则离线降级 */
  function loadRules() {
    if (loadingRules) return loadingRules;
    loadingRules = doLoadRules().finally(() => { loadingRules = null; });
    return loadingRules;
  }
  async function doLoadRules() {
    const c = cfg();
    try {
      if (!c.serverUrl) throw new Error('未绑定服务端');
      const s = await api(c.serverUrl, `/api/reading/effective?grade=${encodeURIComponent(c.readingGrade || '')}&schoolId=${encodeURIComponent(c.readingSchoolId || '')}`);
      if (!s || !s.rule) throw new Error('服务端未返回规则');
      schedule = s;
      rules = s.rule;
      safeLog('规则与时段已同步：阈值 ' + rules.threshold_db + 'dB / 当前' + (s.inWindow ? '读书时段内' : '非读书时段'));
    } catch (e) {
      rules = rules || localDefaultRule();
      schedule = fallbackSchedule();
      safeLog('时段接口不可用，离线降级：' + e.message);
    }
    return rules;
  }

  /** 接收一帧指标（采集窗通过 IPC 传来；仅数值） */
  function onFrame(metric) {
    if (!enabled || !rules || !inActiveWindow()) return;
    const rel = relativeDb(metric && metric.dbfs);
    const t = now();
    frameWindow.push({ dbfs: rel, frameMs: metric && metric.frameMs > 0 ? metric.frameMs : 100 }, t);
    const snap = frameWindow.snapshot();
    const threshold = Number(rules.threshold_db) || 60;
    const holdSec = Number(rules.hold_seconds) || 5;
    const frameRatio = Number(rules.frame_ratio) || 0.6;

    if (state === IDLE) {
      if (snap.peak >= threshold) { warmStart = t; setState(WARMING); }
      return;
    }
    if (state === WARMING) {
      const held = (t - warmStart) / 1000;
      const above = snap.avg >= threshold * frameRatio;
      if (snap.peak < threshold || !above) { setState(IDLE); return; }
      if (held >= holdSec) triggerReward(snap);
      return;
    }
    if (state === COOLDOWN) {
      const cd = (Number(rules.cooldown_seconds) || 10) * 1000;
      if (t - lastRewardAt >= cd) setState(IDLE);
    }
  }

  function inActiveWindow() {
    const aw = String((rules && rules.active_windows) || '').trim();
    if (!aw) return true; // 旧规则无奖励时段限制
    const d = new Date();
    const mins = d.getHours() * 60 + d.getMinutes();
    return aw.split(',').some(seg => {
      const m = String(seg).trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
      if (!m) return false;
      const s = Number(m[1]) * 60 + Number(m[2]), e = Number(m[3]) * 60 + Number(m[4]);
      return mins >= s && mins < e;
    });
  }

  /** 达标：白名单上报 + 激励台/独立奖励动画 */
  async function triggerReward(snap) {
    lastRewardAt = now();
    setState(REWARD);
    const c = cfg();
    const raw = {
      classroom_id: c.classroomId || '',
      grade: c.readingGrade || '未分组',
      school_id: c.readingSchoolId || '',
      triggered_at: new Date().toISOString(),
      peak_db: snap.peak || 0,
      avg_db: snap.avg || 0,
      hold_seconds: Number(rules.hold_seconds) || 5,
      session_key: sessionKey,
      client_version: '1.0.0',
    };
    try {
      const payload = reportBuilder.buildEvent(raw, privacyCfg.report);
      if (c.serverUrl) api(c.serverUrl, '/rest/v1/reading_events', { method: 'POST', body: payload })
        .catch(e => safeLog('上报失败：' + e.message));
    } catch (e) { safeLog('指标构造被拒：' + e.message); }

    rewardsThisSession += 1;
    if (stageWindow && !stageWindow.isDestroyed()) {
      signalStage({ type: 'REWARD', peak: snap.peak, text: '读书声响亮，继续保持！' });
    } else {
      showReward(snap);
    }
    const maxR = Number(rules.max_rewards_per_session) || 5;
    if (rewardsThisSession >= maxR) {
      safeLog('本场奖励次数达上限 ' + maxR + '，停止采集');
      stop();
      return;
    }
    setState(COOLDOWN);
  }

  function showReward(snap) {
    try {
      if (rewardWindow && !rewardWindow.isDestroyed()) rewardWindow.close();
      rewardWindow = new BrowserWindow({
        width: 900, height: 600, resizable: false, alwaysOnTop: true,
        frame: false, transparent: true, skipTaskbar: true,
        webPreferences: { nodeIntegration: false, contextIsolation: true },
      });
      rewardWindow.loadFile(path.join(RENDERER, 'reading-reward.html'), {
        query: { peak: String(snap.peak || 0), text: encodeURIComponent('读书声响亮，继续保持！') },
      });
      const win = rewardWindow;
      const close = () => { if (win && !win.isDestroyed()) win.close(); if (rewardWindow === win) rewardWindow = null; };
      const timer = setTimeout(close, 8000);
      win.on('closed', () => { clearTimeout(timer); if (rewardWindow === win) rewardWindow = null; });
    } catch (e) { safeLog('奖励窗失败：' + e.message); }
  }

  function signalStage(payload) {
    try { if (stageWindow && !stageWindow.isDestroyed()) stageWindow.webContents.send('stage-signal', payload); } catch (_) {}
  }

  function openStage() {
    if (stageWindow && !stageWindow.isDestroyed()) { stageWindow.show(); return; }
    try {
      const c = cfg();
      const w = schedule && schedule.currentWindow;
      stageWindow = new BrowserWindow({
        width: 1920, height: 1080, resizable: false, movable: false,
        fullscreen: true, alwaysOnTop: true, frame: false, skipTaskbar: true,
        backgroundColor: '#0e0d0c',
        webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
      });
      stageWindow.loadFile(path.join(RENDERER, 'reading-stage.html'), {
        query: {
          server: String(c.serverUrl || ''),
          grade: String(c.readingGrade || ''),
          className: String(c.classroomName || c.classroomId || ''),
          classroomName: String(c.classroomName || c.classroomId || ''),
          window: String(w ? (w.label || (w.start + '-' + w.end)) : ''),
        },
      });
      stageWindow.webContents.on('did-finish-load', () => notifyState());
      const win = stageWindow;
      win.on('closed', () => { if (stageWindow === win) stageWindow = null; });
      safeLog('全屏激励台已打开' + (w ? '：' + (w.label || w.start + '-' + w.end) : ''));
    } catch (e) { safeLog('激励台窗口失败：' + e.message); }
  }
  function closeStage() {
    if (stageWindow && !stageWindow.isDestroyed()) stageWindow.close();
    stageWindow = null;
    notifyState();
  }
  function dismissStage() {
    dismissedWindowKey = windowKey(schedule && schedule.currentWindow, schedule);
    closeStage();
    if (!manualEnabled) stop();
  }

  function createCaptureWindow() {
    if (captureWindow && !captureWindow.isDestroyed()) return;
    captureWindow = new BrowserWindow({
      width: 1, height: 1, show: false, frame: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
    });
    captureWindow.loadFile(path.join(RENDERER, 'reading-capture.html'));
    captureWindow.on('closed', () => { captureWindow = null; });
  }
  function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function beginCapture() {
    if (enabled) return;
    enabled = true;
    sessionKey = todayKey() + '-' + Math.random().toString(36).slice(2, 8);
    rewardsThisSession = 0;
    lastRewardAt = 0;
    setState(IDLE);
    if (!rules) loadRules();
    createCaptureWindow();
    try { if (captureWindow && captureWindow.webContents) captureWindow.webContents.send('reading-start'); } catch (_) {}
    safeLog('已启动采集');
    notifyState();
  }
  function endCapture() {
    if (!enabled) return;
    enabled = false;
    setState(IDLE);
    try { if (captureWindow && captureWindow.webContents) captureWindow.webContents.send('reading-stop'); } catch (_) {}
    if (captureWindow && !captureWindow.isDestroyed()) captureWindow.close();
    captureWindow = null;
    safeLog('已停止采集');
    notifyState();
  }

  /** 时段轮询：服务端判定为准，时段开始自动开窗+采集，结束自动退出 */
  async function refreshSchedule() {
    await loadRules();
    const c = cfg();
    const s = schedule || fallbackSchedule();
    const w = s.currentWindow;
    const key = windowKey(w, s);
    const eligible = !!(s.inWindow && w && w.autoStage !== false && c.readingAutoEnabled !== false && key !== dismissedWindowKey);
    if (eligible && !autoActive) {
      autoActive = true;
      safeLog('进入读书时段，自动开启激励台与采集');
      beginCapture();
      openStage();
    } else if (!eligible && autoActive) {
      autoActive = false;
      dismissedWindowKey = '';
      closeStage();
      if (!manualEnabled) endCapture();
      safeLog('读书时段结束，已退出全屏并释放麦克风');
    } else if (stageWindow && !stageWindow.isDestroyed() && w) {
      // 同一时段内保持窗口，规则变更只刷新状态
      notifyState();
    }
  }
  function startScheduler() {
    if (scheduler) return;
    refreshSchedule();
    scheduler = setInterval(refreshSchedule, 20000);
  }

  function start() {
    manualEnabled = true;
    beginCapture();
    startScheduler();
    return true;
  }
  function stop() {
    manualEnabled = false;
    if (autoActive) dismissedWindowKey = windowKey(schedule && schedule.currentWindow, schedule);
    autoActive = false;
    closeStage();
    endCapture();
    return true;
  }
  function toggle() { return manualEnabled ? (stop(), false) : (start(), true); }
  function isEnabled() { return enabled; }

  function getState() {
    const snap = frameWindow.snapshot();
    const w = schedule && schedule.currentWindow;
    return {
      enabled, manualEnabled, autoActive, state,
      threshold: rules ? Number(rules.threshold_db) : 0,
      peak: isFinite(snap.peak) ? snap.peak : 0,
      grade: (schedule && schedule.grade) || cfg().readingGrade || '',
      currentWindow: w || null,
      nextWindow: (schedule && schedule.nextWindow) || null,
      minutesLeft: schedule ? Number(schedule.minutesLeft) || 0 : 0,
      stageOpen: !!(stageWindow && !stageWindow.isDestroyed()),
    };
  }
  /** 激励台 IPC 用：会话状态与服务端排行（仅聚合指标） */
  async function getStageSession() {
    const s = await loadRules();
    if (!schedule) schedule = fallbackSchedule();
    const stateNow = getState();
    return Object.assign({}, schedule, {
      stageState: state,
      peak: stateNow.peak,
      enabled: stateNow.enabled,
      autoActive: stateNow.autoActive,
      className: cfg().classroomName || cfg().classroomId || '',
    });
  }
  async function getRankings(grain) {
    const c = cfg();
    const g = String((schedule && schedule.grade) || c.readingGrade || '');
    if (!c.serverUrl) return { grade: g, grain, generatedAt: new Date().toISOString(), label: '离线', totalClasses: 0, items: [] };
    return api(c.serverUrl, `/api/reading/rankings?grade=${encodeURIComponent(g)}&grain=${encodeURIComponent(grain || 'day')}`);
  }

  function dispose() {
    if (scheduler) { clearInterval(scheduler); scheduler = null; }
    stop();
    try { if (rewardWindow && !rewardWindow.isDestroyed()) rewardWindow.close(); } catch (_) {}
  }

  // IPC：采集窗回传帧指标
  if (!frameHandler) {
    frameHandler = (_event, metric) => onFrame(metric);
    ipcMain.on('reading-frame', frameHandler);
  }

  return {
    start, stop, toggle, isEnabled, getState, loadRules, onFrame,
    startScheduler, refreshSchedule, getStageSession, getRankings,
    dismissStage, dispose,
  };
}

module.exports = { createReadingEngine, IDLE, WARMING, REWARD, COOLDOWN };
