const path = require('path');
const SRC = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/src';
const { createReadingEngine } = require(path.join(SRC, 'reading.js'));

function pad(n){ return String(n).padStart(2,'0'); }
function hhmm(d){ return pad(d.getHours())+':'+pad(d.getMinutes()); }

async function runCase(label, windowOfNow, expectReward) {
  const created = [];
  const posts = [];
  function MockBrowserWindow(opts) {
    this.opts = opts || {}; created.push(this);
    this.webContents = { on: () => {}, send: (ch, p) => { if (ch === 'reading-signal') posts.push({ signal: p }); } };
    this.isDestroyed = () => false; this.isMinimized = () => false;
    this.loadFile = () => {}; this.on = () => {}; this.close = () => {};
    this.show = () => {}; this.focus = () => {}; this.setAlwaysOnTop = () => {};
    this.setFullScreen = () => {}; this.isFullScreen = () => false; this.isMaximized = () => false;
    this.restore = () => {};
  }
  const now = new Date();
  const win = { id: 'tw_test', days: [1,2,3,4,5,6,7], start: hhmm(windowOfNow.start), end: hhmm(windowOfNow.end), autoStage: false, enabled: true };
  const rule = {
    id: 'rr_test', scope: 'grade', grade: 'G', threshold_db: 30, hold_seconds: 1,
    window_seconds: 30, frame_ratio: 0.6, cooldown_seconds: 10, max_rewards_per_session: 5,
    active_windows: '', time_windows: JSON.stringify([win]), enabled: true,
  };
  const scheduleResp = { grade: 'G', inWindow: !!expectReward, currentWindow: expectReward ? win : null, nextWindow: null, minutesLeft: 5, rule };
  const api = async (base, p, opts) => {
    if (String(p).startsWith('/api/reading/effective')) return scheduleResp;
    if (String(p).startsWith('/rest/v1/reading_events')) { if (opts && opts.method === 'POST') posts.push({ event: opts.body }); return [{}]; }
    if (String(p).startsWith('/rest/v1/reading_daily')) return [];
    return [];
  };
  const engine = createReadingEngine({
    BrowserWindow: MockBrowserWindow,
    ipcMain: { on: () => {}, removeListener: () => {} },
    RENDERER: '',
    getConfig: () => ({ serverUrl: 'http://127.0.0.1:8080', readingGrade: 'G', classroomId: 'c1', readingCal: 90, classroomName: '测试班' }),
    api, log: (m) => { if (/状态|达标/.test(m)) console.log('   log:', m); }, onStateChange: () => {},
  });
  await engine.loadRules();
  engine.start();
  const rewardWinBefore = created.length;
  for (let i = 0; i < 32; i++) {
    engine.onFrame({ dbfs: -40, frameMs: 100 });
    await new Promise(r => setTimeout(r, 60));
  }
  const rewardWins = created.filter(w => w.opts && w.opts.width === 900);
  const eventPosts = posts.filter(p => p.event);
  const st = engine.getState();
  const ok = expectReward
    ? (rewardWins.length === 1 && eventPosts.length === 1)
    : (rewardWins.length === 0 && eventPosts.length === 0 && st.state === 'IDLE');
  console.log(`[CASE ${label}] expectReward=${expectReward} rewardWindows=${rewardWins.length} eventPosts=${eventPosts.length} state=${st.state} => ${ok ? 'PASS' : 'FAIL'}`);
  engine.dispose();
  return ok;
}

(async () => {
  const now = new Date();
  const past = new Date(now.getTime() - 10 * 60000);
  const future = new Date(now.getTime() + 180 * 60000);
  const a = await runCase('非读书时段', { start: past, end: past }, false);
  const b = await runCase('读书时段内', { start: new Date(now.getTime() - 2 * 60000), end: new Date(now.getTime() + 10 * 60000) }, true);
  console.log('RESULT ' + (a && b ? 'ALL_PASS' : 'FAILED'));
  process.exit(a && b ? 0 : 1);
})();
