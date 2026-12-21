'use strict';
// 预览用 mock：注入与真实 stageApi 同形的接口，供设计走查截图（不进交付包）。
const { contextBridge, ipcRenderer } = require('electron');
const now = Date.now();
const raw = [], hist = [];
for (let i = 0; i < 90; i++) {
  const t = now - 9000 + i * 100;
  const env = i < 78 ? 1 : 0.35;
  raw.push([Math.round((-46 + Math.sin(i * 0.33) * 14 + (Math.random() * 6 - 3) - (i < 78 ? 0 : 22)) * 10) / 10, t]);
  hist.push([Math.round((66 + Math.sin(i * 0.3) * 12 + Math.random() * 5) * 10) / 10, t]);
}
let fc = 1800;
contextBridge.exposeInMainWorld('stageApi', {
  ensureCapture: () => Promise.resolve({ enabled: true }),
  getSession: () => Promise.resolve({
    grade: '三年级',
    currentWindow: { label: '周三 08:00–08:20', start: '08:00', end: '08:20', autoStage: true },
    nextWindow: null, minutesLeft: 14, stageState: 'WARMING', peak: 72.4,
  }),
  getRankings: () => Promise.resolve((process.env.EMPTY_RANK === '1' || process.argv.indexOf('emptyrank') >= 0) ? {
    label: '三年级 · 今日', activeClasses: 0,
    items: [
      { rank: 1, classroomName: '三年级(1)班', times: 0, holdMinutes: 0 },
      { rank: 2, classroomName: '三年级(2)班', times: 0, holdMinutes: 0 },
      { rank: 3, classroomName: '三年级(3)班', times: 0, holdMinutes: 0 },
    ],
  } : {
    label: '三年级 · 今日', activeClasses: 6,
    items: [
      { rank: 1, classroomName: '三年级(2)班', times: 38, holdMinutes: 42 },
      { rank: 2, classroomName: '三年级(5)班', times: 31, holdMinutes: 35 },
      { rank: 3, classroomName: '三年级(1)班', times: 24, holdMinutes: 28 },
      { rank: 4, classroomName: '三年级(3)班', times: 18, holdMinutes: 21 },
      { rank: 5, classroomName: '三年级(4)班', times: 11, holdMinutes: 13 },
      { rank: 6, classroomName: '三年级(6)班', times: 7, holdMinutes: 8 },
    ],
  }),
  exitStage: () => Promise.resolve({ ok: true }),
  windowAction: a => ipcRenderer.invoke('stage-window', a).catch(e => ({ ok: false, error: e.message })),
  onWindowState: cb => {
    const h = (_e, s) => cb(s);
    ipcRenderer.on('stage-window-state', h);
    return () => ipcRenderer.removeListener('stage-window-state', h);
  },
  getTelemetry: () => {
    fc += 10;
    raw.push([Math.round((-48 + Math.random() * 10) * 10) / 10, Date.now()]);
    if (raw.length > 120) raw.shift();
    return Promise.resolve({
      mode: 'mic', micStatus: { status: 'ok', detail: '' },
      rawDbfs: raw[raw.length - 1][0], peakRawDbfs: -28.5, rawHistory: raw.slice(),
      frameCount: fc, lastFrameAgeMs: 40, device: 'Default - 麦克风 (USB Audio Device)', devices: [], sampleRate: 48000,
      trackMuted: false, readyState: 'live', ctxState: 'running',
      history: hist, currentDb: 71.8, threshold: 60, holdSeconds: Number(process.env.MOCK_HOLD || 5), windowSeconds: 30, frameRatio: 0.6,
      cooldownSeconds: 10, maxRewards: 5, state: 'WARMING', holdMs: 2400, holdTarget: 5000,
      todayCount: 3, todayPeak: 78.2, streak: 5,
      events: [{ time: new Date().toISOString(), text: '三年级(2)班 达标 5s', peak: 78.2 }],
    });
  },
  toggleDemo: () => Promise.resolve({ active: true }),
  setGain: () => Promise.resolve({ gain: 1 }),
  onSignal: () => () => {},
});
