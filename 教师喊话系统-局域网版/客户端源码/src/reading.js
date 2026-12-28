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
const overlay = require('./window-lift');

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
  let rewardsCapKey = '';      // 已达奖励上限的时段 key：只停继续发奖，不关激励台/不停采集
  let frameHandler = null;
  let statusHandler = null;
  let loadingRules = null;
  let scheduler = null;
  let gradeLookupDone = false;
  let dismissedWindowKey = '';
  let stageMinFromFullscreen = false; // 从全屏状态点了最小化：恢复时回到全屏

  // —— 调试面板遥测层：全部只处理 dB 数值，绝不接触/缓存音频样本 ——
  const history = [];        // 最近相对分贝序列 [{v,t}]，仅数字，最多 120 点
  const rawHistory = [];     // 最近原始 dBFS 序列 [[dbfs,t]]，真实麦克风波形（不做换算/不限幅），最多 120 点
  const recentEvents = [];   // 最近达标事件（聚合字段），最多 12 条
  let currentDb = 0;         // 最近一帧相对分贝
  let lastRawDbfs = -120;    // 最近一帧采集页原始 dBFS（诊断用：区分"麦克风没声音"与"换算问题"）
  let peakRawDbfs = -120;    // 本会话原始 dBFS 峰值（同上）
  let sessionPeak = 0;       // 本会话峰值 dB
  let lastHistoryAt = 0;     // 波形采样限流时间戳
  // 采集页回传的麦克风状态 + 诊断（设备/采样率/静音/帧计数），用于故障可见
  let micStatus = {
    status: 'idle', detail: '', device: '', devices: [], sampleRate: 0,
    muted: false, readyState: '', ctxState: '', frames: 0, lastFrameAt: 0,
  };
  let todaySummary = null, todaySummaryAt = 0;   // 今日汇总后台缓存：不阻塞波形遥测
  let gain = 1;              // 调试增益，默认 1（不改变既有校准口径）
  // 演示模式：独立影子状态机，只驱动调试面板，不触碰真实采集/上报
  let demoActive = false, demoTimer = null, demoPhase = 0, demoHold = 0;
  let demoState = IDLE, demoCount = 0, demoPeak = 0;

  const frameWindow = audioFrame.createWindow(1000);

  function now() { return Date.now(); }
  function cfg() { return getConfig() || {}; }
  function safeLog(msg) { try { log('[读书声] ' + msg); } catch (_) {} }
  function notifyState() { try { if (onStateChange) onStateChange(getState()); } catch (_) {} }

  /**
   * dBFS → 相对分贝（近似 A 声级）。
   * 默认 CAL=90：让典型读书声 dBFS≈-30 映射到 60dB 阈值附近，喊声 dBFS≈-10 到 80dB。
   * 兼容旧占位值：config.readingCal=34（1.1.x 遗留）会导致读数恒低于阈值、永不达标，
   * 低于 40 时视为未定标并自动纠正到 90；如需自定义请在 config.json 填 >=40 的值。
   */
  function calibration() {
    const cal = Number(cfg().readingCal);
    if (!isFinite(cal) || cal < 40) return 90;
    return cal;
  }
  function relativeDb(dbfs) {
    const CAL = calibration();
    return !isFinite(dbfs) ? 0 : Math.max(0, Math.round((dbfs + CAL) * gain * 10) / 10);
  }

  /** 记录一帧相对分贝到可视化历史（仅数值；按 80ms 限流，保留最近 ~10 秒） */
  function pushHistory(rel, t) {
    currentDb = rel;
    if (rel > sessionPeak) sessionPeak = rel;
    if (t - lastHistoryAt < 80) return;
    lastHistoryAt = t;
    history.push({ v: rel, t: t });
    while (history.length > 120) history.shift();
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
  /** 一体机未手工填写 readingGrade 时，按已绑定教室自动识别年级，避免读到全校兜底规则 */
  async function ensureReadingGrade(c) {
    if (c.readingGrade) return String(c.readingGrade);
    if (gradeLookupDone) return '';
    gradeLookupDone = true;
    if (!c.serverUrl || !c.classroomId) return '';
    try {
      const rows = await api(c.serverUrl, `/rest/v1/classrooms?id=eq.${encodeURIComponent(c.classroomId)}&select=grade,grade_id,gradeId,name`);
      const row = Array.isArray(rows) ? rows[0] : null;
      const g = String((row && (row.grade || row.grade_name || row.gradeName || row.grade_id)) || '').trim();
      if (g) {
        c.readingGrade = g;
        safeLog('已按教室自动识别年级：' + g);
        return g;
      }
    } catch (e) {
      safeLog('教室年级自动识别失败：' + e.message);
    }
    return '';
  }
  /**
   * 服务端 /api/reading/effective 返回 camelCase 规则，而本模块一律按 snake_case 读取。
   * 若不归一化，time_windows 会丢失 → inActiveWindow() 恒为 false → 永不达标、排行永远是 0。
   */
  function normalizeRule(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const r = Object.assign({}, raw);
    const map = {
      thresholdDb: 'threshold_db', holdSeconds: 'hold_seconds', windowSeconds: 'window_seconds',
      frameRatio: 'frame_ratio', cooldownSeconds: 'cooldown_seconds',
      maxRewardsPerSession: 'max_rewards_per_session', activeWindows: 'active_windows',
      timeWindows: 'time_windows', schoolId: 'school_id',
    };
    Object.keys(map).forEach(camel => {
      const snake = map[camel];
      if (r[snake] === undefined || r[snake] === null) r[snake] = r[camel];
    });
    // timeWindows 为数组时 parseWindows 可直接用；统一成字符串也无妨，二者皆兼容
    return r;
  }
  async function doLoadRules() {
    const c = cfg();
    try {
      if (!c.serverUrl) throw new Error('未绑定服务端');
      const grade = await ensureReadingGrade(c);
      const s = await api(c.serverUrl, `/api/reading/effective?grade=${encodeURIComponent(grade || '')}&schoolId=${encodeURIComponent(c.readingSchoolId || '')}`);
      if (!s || !s.rule) throw new Error('服务端未返回规则');
      schedule = s;
      rules = normalizeRule(s.rule);
      safeLog('规则与时段已同步：阈值 ' + rules.threshold_db + 'dB / 持续 ' + rules.hold_seconds +
        's / 当前' + (s.inWindow ? '读书时段内' : '非读书时段') + ' / 时段数 ' + parseWindows(rules).length);
    } catch (e) {
      rules = rules || localDefaultRule();
      schedule = fallbackSchedule();
      safeLog('时段接口不可用，离线降级：' + e.message);
    }
    return rules;
  }

  /** 记录一帧原始 dBFS 到真实麦克风波形历史（仅数值，不做换算/不限幅；120 点 ≈ 6 秒） */
  function pushRawHistory(dbfs, t) {
    rawHistory.push([isFinite(dbfs) ? dbfs : -120, t]);
    while (rawHistory.length > 120) rawHistory.shift();
  }

  /** 接收一帧指标（采集窗通过 IPC 传来；仅数值） */
  function onFrame(metric) {
    const rawDbfs = Number(metric && metric.dbfs);
    const t = now();
    // 帧诊断必须先于业务守卫：即使规则未加载/非读书时段，也能证明"采集帧在跑"。
    micStatus.frames = Number(metric && metric.frames) || micStatus.frames + 1;
    micStatus.lastFrameAt = t;
    if (isFinite(rawDbfs)) {
      lastRawDbfs = rawDbfs;
      if (rawDbfs > peakRawDbfs) peakRawDbfs = rawDbfs;
    }
    pushRawHistory(rawDbfs, t);
    if (!enabled || !rules) return;
    const rel = relativeDb(rawDbfs);
    // 波形观察独立于业务时段：只要采集开着（自动时段或手动开启），波形就随麦克风实时更新。
    // 这样非读书时段手动测试麦克风也能看到声压曲线，不再是一片静止。
    pushHistory(rel, t);
    frameWindow.push({ dbfs: rel, frameMs: metric && metric.frameMs > 0 ? metric.frameMs : 100 }, t);
    const snap = frameWindow.snapshot();
    // 达标判定/事件上报严格限定在级长配置的读书时段内：非时段只观察波形，不判定、不弹窗、不上报。
    if (!inActiveWindow()) {
      if (state !== IDLE) setState(IDLE);
      return;
    }
    const threshold = Number(rules.threshold_db) || 60;
    const holdSec = Number(rules.hold_seconds) || 5;
    const frameRatio = Number(rules.frame_ratio) || 0.6;

    if (state === IDLE) {
      if (rewardsCappedNow()) return; // 本时段奖励已满：保持 IDLE，仅显示波形
      if (snap.peak >= threshold) { warmStart = t; setState(WARMING); }
      return;
    }
    if (state === WARMING) {
      const held = (t - warmStart) / 1000;
      const above = snap.avg >= threshold * frameRatio;
      if (snap.peak < threshold || !above) { setState(IDLE); return; }
      if (held >= holdSec) {
        if (rewardsCappedNow()) { setState(IDLE); return; }
        triggerReward(snap);
      }
      return;
    }
    if (state === COOLDOWN) {
      const cd = (Number(rules.cooldown_seconds) || 10) * 1000;
      if (t - lastRewardAt >= cd) setState(IDLE);
    }
  }

  /**
   * 当前是否处于级长配置的读书时段。
   * 口径唯一：读取规则的 time_windows（新版）或 active_windows（旧版，由 parseWindows 兼容）。
   * 注意：未配置任何时段时视为「非读书时段」，不再默认全天放行——避免非时段弹出达标奖励窗。
   */
  function inActiveWindow() {
    if (!rules) return false;
    const d = new Date();
    // 优先按本地规则时段判定（时段边界精确到分钟，不受 20s 轮询延迟影响）；
    // 规则尚未同步到时段时，退回服务端已判定的 currentWindow 作为兜底。
    if (parseWindows(rules).some(w => windowContains(w, d))) return true;
    const sw = schedule && schedule.currentWindow;
    return !!(sw && windowContains(sw, d));
  }

  /** 当前读书时段的唯一标识（奖励上限按"每个读书时段"计，换时段/重开采集则重新计） */
  function currentWindowKey() {
    const w = (schedule && schedule.currentWindow) ||
      (rules ? parseWindows(rules).find(x => windowContains(x, new Date())) : null);
    return w ? windowKey(w, schedule) : '__nowindow__';
  }
  function rewardsCappedNow() {
    return !!rewardsCapKey && rewardsCapKey === currentWindowKey();
  }

  /** 达标：白名单上报 + 激励台/独立奖励动画（双保险：非读书时段一律不触发） */
  async function triggerReward(snap) {
    if (!inActiveWindow()) return;
    lastRewardAt = now();
    setState(REWARD);
    const c = cfg();
    const raw = {
      classroom_id: c.classroomId || '',
      grade: c.readingGrade || '未分组',
      school_id: c.readingSchoolId || (rules && rules.school_id) || '',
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
    // 事件流：仅本地内存保留聚合字段（时间/班级/峰值/时长），最多 12 条，不落盘、不含音频
    try {
      recentEvents.unshift({
        time: new Date().toISOString(),
        text: (cfg().classroomName || cfg().classroomId || '本班') + ' 达标 ' + (Number(rules.hold_seconds) || 5) + 's',
        peak: Math.round((snap.peak || 0) * 10) / 10,
      });
      if (recentEvents.length > 12) recentEvents.pop();
    } catch (_) {}
    if (stageWindow && !stageWindow.isDestroyed()) {
      signalStage({ type: 'REWARD', peak: snap.peak, text: '读书声响亮，继续保持！' });
    } else {
      showReward(snap);
    }
    const maxR = Number(rules.max_rewards_per_session) || 5;
    if (rewardsThisSession >= maxR) {
      // 关键：达到本场奖励上限只停止继续发 +1，绝不 stop()/closeStage()——
      // 激励台与麦克风采集中保持到读书时段结束，窗口不会"一会儿就没了"。
      rewardsCapKey = currentWindowKey();
      safeLog('本场奖励次数达上限 ' + maxR + '，仅停止继续奖励；激励台与波形保持到读书时段结束');
      setState(COOLDOWN);
      return;
    }
    setState(COOLDOWN);
  }

  function showReward(snap) {
    if (!inActiveWindow()) return; // 非读书时段绝不弹达标 +1 窗口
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
      overlay.lift(rewardWindow, true);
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
    if (stageWindow && !stageWindow.isDestroyed()) { showStage(); return; }
    try {
      const c = cfg();
      const w = schedule && schedule.currentWindow;
      stageWindow = new BrowserWindow({
        // 无边框窗口：默认全屏激励台；标题栏提供 最小化 / 最大化还原 / 关闭，
        // 因此需允许 resizable/movable/minimizable/maximizable（全屏→窗口化后才可拖动缩放）。
        // skipTaskbar:false —— 最小化后仍保留任务栏按钮，用户能点回激励台，不再"最小化即失踪"。
        title: '读书声 · 全屏激励台',
        width: 1920, height: 1080, resizable: true, movable: true, minimizable: true, maximizable: true,
        fullscreen: true, alwaysOnTop: true, frame: false, skipTaskbar: false,
        backgroundColor: '#0c0b0a',
        webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') },
      });
      overlay.lift(stageWindow, true);
      stageWindow.loadFile(path.join(RENDERER, 'reading-stage.html'), {
        query: {
          server: String(c.serverUrl || ''),
          grade: String(c.readingGrade || ''),
          className: String(c.classroomName || c.classroomId || ''),
          classroomName: String(c.classroomName || c.classroomId || ''),
          window: String(w ? (w.label || (w.start + '-' + w.end)) : ''),
        },
      });
      stageWindow.webContents.on('did-finish-load', () => { notifyState(); pushWinState(); });
      const win = stageWindow;
      // 把全屏/最大化状态同步给激励台，标题栏按钮据此切换"最大化 ↔ 还原"图标
      const pushWinState = () => {
        try {
          if (!win.isDestroyed()) win.webContents.send('stage-window-state', {
            fullscreen: win.isFullScreen() && !win.isDestroyed(),
            maximized: win.isMaximized() && !win.isDestroyed(),
          });
        } catch (_) {}
      };
      ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'restore'].forEach(ev => win.on(ev, pushWinState));
      // 从任务栏/托盘恢复：若最小化前是全屏，恢复后自动回到全屏激励台
      win.on('restore', () => {
        if (stageMinFromFullscreen && !win.isDestroyed()) {
          stageMinFromFullscreen = false;
          try { win.setFullScreen(true); } catch (_) {}
        }
        notifyState();
      });
      win.on('minimize', () => notifyState());
      win.on('closed', () => { if (stageMinFromFullscreen) stageMinFromFullscreen = false; if (stageWindow === win) stageWindow = null; notifyState(); });
      safeLog('全屏激励台已打开' + (w ? '：' + (w.label || w.start + '-' + w.end) : ''));
    } catch (e) { safeLog('激励台窗口失败：' + e.message); }
  }
  function closeStage() {
    if (stageWindow && !stageWindow.isDestroyed()) stageWindow.close();
    stageWindow = null;
    stageMinFromFullscreen = false;
    notifyState();
  }
  /** 最小化前记录是否全屏（由主进程 stage-window IPC 调用） */
  function noteStageMinimized(wasFullscreen) {
    stageMinFromFullscreen = !!wasFullscreen;
  }
  /** 恢复/显示激励台：已存在则还原最小化并回到全屏；未打开且采集开启则重新打开 */
  function showStage() {
    if (stageWindow && !stageWindow.isDestroyed()) {
      try {
        if (stageWindow.isMinimized()) stageWindow.restore();
        stageWindow.show();
        overlay.lift(stageWindow, true);
        if (stageMinFromFullscreen) {
          stageMinFromFullscreen = false;
          stageWindow.setFullScreen(true);
        }
        stageWindow.focus();
      } catch (_) {}
      notifyState();
      return true;
    }
    if (!enabled) return false;
    openStage();
    return !!(stageWindow && !stageWindow.isDestroyed());
  }
  function dismissStage() {
    dismissedWindowKey = windowKey(schedule && schedule.currentWindow, schedule);
    closeStage();
    if (!manualEnabled) stop();
  }

  function createCaptureWindow() {
    if (captureWindow && !captureWindow.isDestroyed()) {
      // 窗口已存在：若采集未真正开始则补发一次启动信号（幂等由采集页 startMic 保证）
      try { captureWindow.webContents.send('reading-start'); } catch (_) {}
      return;
    }
    captureWindow = new BrowserWindow({
      width: 1, height: 1, show: false, frame: false,
      // 关键修复：隐藏窗口默认会被 Chromium 后台节流，定时器/音频被暂停 → 波形不动。
      // 关闭后台节流，保证 setInterval 采样在不可见窗口里照常运行。
      webPreferences: {
        nodeIntegration: false, contextIsolation: true,
        backgroundThrottling: false,
        preload: path.join(__dirname, 'preload.js'),
      },
    });
    // 关键修复：必须在页面脚本注册 onStart 之后（did-finish-load）再发 reading-start，
    // 否则 loadFile 后立刻 send 会因竞态丢失，采集页永远收不到启动信号、波形不动。
    const win = captureWindow;
    win.webContents.on('did-finish-load', () => {
      if (enabled) { try { if (!win.isDestroyed()) win.webContents.send('reading-start'); } catch (_) {} }
    });
    win.loadFile(path.join(RENDERER, 'reading-capture.html'));
    win.on('closed', () => { if (captureWindow === win) captureWindow = null; });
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
    rewardsCapKey = '';
    lastRewardAt = 0;
    micStatus = Object.assign({}, micStatus, { status: 'starting', detail: '', frames: 0, lastFrameAt: 0 });
    resetTelemetry();
    setState(IDLE);
    if (!rules) loadRules();
    // 启动信号统一在采集页 did-finish-load 后发送（见 createCaptureWindow），避免竞态丢失
    createCaptureWindow();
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
      stageMinimized: !!(stageWindow && !stageWindow.isDestroyed() && stageWindow.isMinimized()),
    };
  }
  /* ------------------------------------------------------------------ *
   * 调试面板 · 演示模式（影子引擎）
   * 只生成合成 dB 数值驱动波形与视觉反馈；绝不写 reading_events、不改真实会话。
   * ------------------------------------------------------------------ */
  function demoTick() {
    demoPhase += 0.1;
    const cycle = demoPhase % 12;
    const reading = cycle > 3 && cycle < 9.5;
    let db = reading
      ? 74 + 6 * Math.sin(demoPhase * 2.1) + (Math.random() * 5 - 2.5)
      : 40 + Math.random() * 7;
    db = Math.max(30, Math.min(100, db * gain));
    db = Math.round(db * 10) / 10;
    pushHistory(db, now());
    const threshold = rules ? (Number(rules.threshold_db) || 60) : 60;
    const holdSec = Math.min(3, Number((rules && rules.hold_seconds)) || 5); // 演示压缩到 ≤3s，便于看到闭环
    if (db >= threshold) {
      demoHold += 0.1;
      demoState = WARMING;
      if (demoHold >= holdSec) {
        demoCount += 1;
        if (db > demoPeak) demoPeak = db;
        demoState = REWARD;
        demoHold = 0;
        try {
          recentEvents.unshift({
            time: new Date().toISOString(),
            text: '演示 · ' + (cfg().classroomName || cfg().classroomId || '本班') + ' 达标 ' + holdSec + 's',
            peak: db,
          });
          if (recentEvents.length > 12) recentEvents.pop();
        } catch (_) {}
        signalStage({ type: 'REWARD', peak: db, text: '演示模式 · 读书声响亮！', demo: true });
        setTimeout(function () { if (demoActive && demoState === REWARD) demoState = IDLE; }, 1200);
      }
    } else {
      demoHold = 0;
      if (demoState !== REWARD) demoState = IDLE;
    }
  }
  function startDemo() {
    if (demoActive) return true;
    if (!rules) loadRules();
    demoActive = true; demoPhase = 0; demoHold = 0; demoState = IDLE;
    demoTimer = setInterval(demoTick, 100);
    safeLog('演示模式已开启（不产生真实上报）');
    return true;
  }
  function stopDemo() {
    if (!demoActive && !demoTimer) return true;
    demoActive = false;
    if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
    demoHold = 0; demoState = IDLE;
    safeLog('演示模式已停止');
    return true;
  }
  function toggleDemo(on) { return (on == null ? !demoActive : !!on) ? (startDemo(), true) : (stopDemo(), false); }
  // 增益已禁用（防止人为调高增益让班级更容易达标）；固定 1.0，保留函数名兼容旧调用
  function setGain() {
    gain = 1;
    return gain;
  }
  function resetTelemetry() {
    history.length = 0; rawHistory.length = 0; recentEvents.length = 0;
    currentDb = 0; sessionPeak = 0; lastHistoryAt = 0;
    lastRawDbfs = -120; peakRawDbfs = -120;
  }

  /** 今日汇总（跨会话累计）：从服务端 reading_daily 读取，仅取聚合字段 */
  async function fetchTodaySummary() {
    const c = cfg();
    if (!c.serverUrl || !c.classroomId) return null;
    try {
      const g = String((schedule && schedule.grade) || c.readingGrade || '');
      const rows = await api(c.serverUrl, `/rest/v1/reading_daily?classroom_id=eq.${encodeURIComponent(c.classroomId)}&select=date,times,peak_db&order=date.desc&limit=400`);
      if (!Array.isArray(rows)) return null;
      const day = todayKey();
      const today = rows.filter(r => r.date === day);
      const count = today.reduce((s, r) => s + (Number(r.times) || 0), 0);
      const peak = today.reduce((m, r) => Math.max(m, Number(r.peak_db) || 0), 0);
      // 连续天数：从今天（或最近有数据日）向前逐日检查
      const dates = new Set(rows.map(r => r.date).filter(Boolean));
      let streak = 0;
      const cursor = new Date();
      if (!dates.has(todayKey())) cursor.setDate(cursor.getDate() - 1);
      for (let i = 0; i < 400; i++) {
        const k = cursor.getFullYear() + '-' + String(cursor.getMonth() + 1).padStart(2, '0') + '-' + String(cursor.getDate()).padStart(2, '0');
        if (!dates.has(k)) break;
        streak += 1; cursor.setDate(cursor.getDate() - 1);
      }
      return { date: day, count: count, peak: Math.round(peak * 10) / 10, streak: streak };
    } catch (e) { return null; }
  }

  /** 调试面板遥测：全部为数值/聚合，无音频样本。
   *  关键：绝不 await 网络请求（api 超时 12s），否则波形 500ms 轮询会被拖死，表现为"波形不动"。
   *  规则加载与今日汇总都改为后台触发 + 缓存读取。 */
  function getTelemetry() {
    if (!rules && !loadingRules) loadRules().catch(() => {});
    const st = getState();
    if (now() - todaySummaryAt > 15000) {
      todaySummaryAt = now();
      fetchTodaySummary().then(s => { if (s) todaySummary = s; }).catch(() => {});
    }
    const summary = todaySummary;
    const threshold = rules ? (Number(rules.threshold_db) || 60) : 60;
    const holdSec = rules ? (Number(rules.hold_seconds) || 5) : 5;
    const demo = demoActive;
    return {
      mode: demo ? 'demo' : (st.enabled ? 'mic' : 'off'),
      gain: gain,
      micStatus: { status: micStatus.status, detail: micStatus.detail },
      rawDbfs: Math.round(lastRawDbfs * 10) / 10,
      peakRawDbfs: Math.round(peakRawDbfs * 10) / 10,
      // —— 麦克风诊断：区分"没帧 / 帧静音 / 权限被拒 / 设备选错" ——
      rawHistory: rawHistory.map(p => [p[0], p[1]]),
      frameCount: micStatus.frames,
      lastFrameAgeMs: micStatus.lastFrameAt ? (now() - micStatus.lastFrameAt) : -1,
      device: micStatus.device,
      devices: micStatus.devices.slice(0, 8),
      sampleRate: micStatus.sampleRate,
      trackMuted: micStatus.muted,
      readyState: micStatus.readyState,
      ctxState: micStatus.ctxState,
      micDetail: micStatus.detail,
      history: history.map(h => [h.v, h.t]),
      currentDb: Math.round((demo ? (history.length ? history[history.length - 1].v : 0) : currentDb) * 10) / 10,
      threshold: threshold,
      holdSeconds: holdSec,
      windowSeconds: rules ? (Number(rules.window_seconds) || 30) : 30,
      frameRatio: rules ? (Number(rules.frame_ratio) || 0.6) : 0.6,
      cooldownSeconds: rules ? (Number(rules.cooldown_seconds) || 10) : 10,
      maxRewards: rules ? (Number(rules.max_rewards_per_session) || 5) : 5,
      state: demo ? demoState : st.state,
      holdMs: demo ? Math.round(demoHold * 1000) : (st.state === WARMING ? Math.max(0, now() - warmStart) : 0),
      holdTarget: (demo ? Math.min(3, holdSec) : holdSec) * 1000,
      sessionCount: demo ? demoCount : rewardsThisSession,
      sessionPeak: demo ? Math.round(demoPeak * 10) / 10 : Math.round(sessionPeak * 10) / 10,
      todayCount: summary ? summary.count : (demo ? demoCount : rewardsThisSession),
      todayPeak: summary ? summary.peak : (demo ? Math.round(demoPeak * 10) / 10 : Math.round(sessionPeak * 10) / 10),
      streak: summary ? summary.streak : (demo ? (demoCount > 0 ? 1 : 0) : (rewardsThisSession > 0 ? 1 : 0)),
      events: recentEvents.slice(0, 12),
      className: cfg().classroomName || cfg().classroomId || '',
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

  /** 激励台页面加载时主动启动采集：确保麦克风波形实时显示。
   *  达标判定与事件上报仍严格限定在读书时段（见 onFrame 的时段守卫），
   *  非时段采集仅用于本地波形观察，不产生任何上报、不落盘音频。 */
  function ensureCapture() {
    try {
      if (!enabled) {
        beginCapture();
        safeLog('激励台请求：已启动麦克风采集用于波形实时显示');
      }
      return { enabled: enabled, state: getState() };
    } catch (e) {
      return { enabled: false, state: getState(), error: e.message };
    }
  }

  function dispose() {
    if (scheduler) { clearInterval(scheduler); scheduler = null; }
    stopDemo();
    stop();
    try { if (statusHandler) { ipcMain.removeListener('reading-status', statusHandler); statusHandler = null; } } catch (_) {}
    try { if (frameHandler) { ipcMain.removeListener('reading-frame', frameHandler); frameHandler = null; } } catch (_) {}
    try { if (rewardWindow && !rewardWindow.isDestroyed()) rewardWindow.close(); } catch (_) {}
  }

  // IPC：采集窗回传帧指标
  if (!frameHandler) {
    frameHandler = (_event, metric) => onFrame(metric);
    ipcMain.on('reading-frame', frameHandler);
  }
  // IPC：采集窗回传麦克风状态（授权成功/被拒/无设备），用于波形卡片显示真实原因
  if (!statusHandler) {
    statusHandler = (_event, s) => {
      const p = micStatus;
      micStatus = {
        status: (s && s.status) || p.status || 'unknown',
        detail: (s && s.detail) || '',
        device: (s && s.device) || p.device,
        devices: (s && Array.isArray(s.devices) && s.devices.length) ? s.devices : p.devices,
        sampleRate: (s && s.sampleRate) || p.sampleRate,
        muted: (s && typeof s.muted === 'boolean') ? s.muted : p.muted,
        readyState: (s && s.readyState) || p.readyState,
        ctxState: (s && s.ctxState) || p.ctxState,
        frames: p.frames, lastFrameAt: p.lastFrameAt,
      };
      safeLog('麦克风状态：' + micStatus.status + ' · 设备=' + (micStatus.device || '未知') +
        (micStatus.detail ? ' · ' + micStatus.detail : ''));
    };
    ipcMain.on('reading-status', statusHandler);
  }

  return {
    start, stop, toggle, isEnabled, getState, loadRules, onFrame,
    startScheduler, refreshSchedule, getStageSession, getRankings,
    dismissStage, dispose, ensureCapture, showStage, noteStageMinimized,
    // 调试面板遥测（数值级，不触碰音频样本/真实上报）
    getTelemetry, toggleDemo, setGain, resetTelemetry,
  };
}

module.exports = { createReadingEngine, IDLE, WARMING, REWARD, COOLDOWN };
