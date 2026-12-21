const path = require('path');
const SRC = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/src';
const { createReadingEngine } = require(path.join(SRC, 'reading.js'));
function pad(n){ return String(n).padStart(2,'0'); }
function hhmm(d){ return pad(d.getHours())+':'+pad(d.getMinutes()); }

(async () => {
  const created = [];
  const posts = [];
  const stagesClosed = [];
  function MockBrowserWindow(opts) {
    this.opts = opts || {}; this._destroyed = false; created.push(this);
    this.webContents = { on: () => {}, send: (ch, p) => { if (ch === 'stage-signal' && p) posts.push({ signal: p }); } };
    this.isDestroyed = () => this._destroyed; this.isMinimized = () => false;
    this.loadFile = () => {}; this.on = (ev, cb) => { if (ev === 'closed') this._onClosed = cb; };
    this.close = () => { if (!this._destroyed) { this._destroyed = true; if (this.opts.width === 1920) stagesClosed.push(1); if (this._onClosed) this._onClosed(); } };
    this.show = () => {}; this.focus = () => {}; this.setAlwaysOnTop = () => {};
    this.setFullScreen = () => {}; this.isFullScreen = () => true; this.isMaximized = () => false; this.restore = () => {};
  }
  const now = new Date();
  const win = { id: 'tw_test', days: [1,2,3,4,5,6,7], start: hhmm(new Date(now.getTime() - 2*60000)), end: hhmm(new Date(now.getTime() + 10*60000)), autoStage: true, enabled: true };
  const rule = {
    id: 'rr_test', scope: 'grade', grade: 'G', threshold_db: 30, hold_seconds: 1,
    window_seconds: 30, frame_ratio: 0.6, cooldown_seconds: 1, max_rewards_per_session: 1,
    active_windows: '', time_windows: JSON.stringify([win]), enabled: true,
  };
  const scheduleResp = { grade: 'G', inWindow: true, currentWindow: win, nextWindow: null, minutesLeft: 8, rule };
  const api = async (base, p, opts) => {
    if (String(p).startsWith('/api/reading/effective')) return scheduleResp;
    if (String(p).startsWith('/rest/v1/reading_events')) { if (opts && opts.method === 'POST') posts.push({ event: opts.body }); return [{}]; }
    if (String(p).startsWith('/rest/v1/reading_daily')) return [];
    return [];
  };
  const engine = createReadingEngine({
    BrowserWindow: MockBrowserWindow, ipcMain: { on: () => {}, removeListener: () => {} }, RENDERER: '',
    getConfig: () => ({ serverUrl: 'http://127.0.0.1:8080', readingGrade: 'G', classroomId: 'c1', readingCal: 90, classroomName: '测试班' }),
    api, log: () => {}, onStateChange: () => {},
  });
  await engine.loadRules();
  engine.start();
  engine.showStage();                        // 打开全屏激励台
  const stageBefore = created.filter(w => w.opts.width === 1920);
  for (let i = 0; i < 30; i++) { engine.onFrame({ dbfs: -40, frameMs: 100 }); await new Promise(r => setTimeout(r, 55)); } // 第1次达标（max=1）
  const eventsAfterFirst = posts.filter(p => p.event).length;
  for (let i = 0; i < 45; i++) { engine.onFrame({ dbfs: -40, frameMs: 100 }); await new Promise(r => setTimeout(r, 55)); } // 继续大声 2.5s，不应再发奖也不应关窗
  const st = engine.getState();
  const ok = stageBefore.length === 1 && stagesClosed.length === 0 && st.stageOpen === true && st.enabled === true && eventsAfterFirst === 1;
  console.log(`[CASE 奖励上限后激励台保持] stageCreated=${stageBefore.length} stageClosed=${stagesClosed.length} stageOpen=${st.stageOpen} enabled=${st.enabled} events=${eventsAfterFirst} state=${st.state} => ${ok ? 'PASS' : 'FAIL'}`);
  engine.dispose();
  process.exit(ok ? 0 : 1);
})();
