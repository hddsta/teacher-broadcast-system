'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('clientApi', {
  getState: () => ipcRenderer.invoke('get-state'),
  bind: form => ipcRenderer.invoke('bind', form),
  unbind: () => ipcRenderer.invoke('unbind'),
  rebind: () => ipcRenderer.invoke('rebind'),
  closeNotify: () => ipcRenderer.invoke('close-notify'),
  closeToast: () => ipcRenderer.invoke('close-toast'),
  speechDone: () => ipcRenderer.send('notify-speech-done'),
  onTimetable: callback => {
    ipcRenderer.on('timetable', (_event, rows) => callback(rows));
    return () => ipcRenderer.removeAllListeners('timetable');
  },
  hideTimetable: () => ipcRenderer.send('hide-timetable'),
  toggleTimetable: () => ipcRenderer.invoke('toggle-timetable'),
  toggleTimetablePassthrough: () => ipcRenderer.invoke('toggle-timetable-passthrough'),
  pickFileDir: () => ipcRenderer.invoke('pick-file-dir'),
  setFileDir: dir => ipcRenderer.invoke('set-file-dir', dir),
  openFileDir: () => ipcRenderer.invoke('open-file-dir'),
  openReceivedFile: filePath => ipcRenderer.invoke('open-received-file', filePath),
  retryFile: id => ipcRenderer.invoke('retry-file', id),
  clearFileHistory: () => ipcRenderer.invoke('clear-file-history'),
  deleteReceivedFile: id => ipcRenderer.invoke('delete-received-file', id),
  deleteRecent: id => ipcRenderer.invoke('delete-recent', id),
  clearRecent: () => ipcRenderer.invoke('clear-recent'),
  // 今日作业全屏幻灯片
  openSlideshow: () => ipcRenderer.invoke('open-slideshow'),
  closeSlideshow: () => ipcRenderer.invoke('close-slideshow'),
  getSlideshowDuration: () => ipcRenderer.invoke('get-slideshow-duration'),
  setSlideshowDuration: seconds => ipcRenderer.invoke('set-slideshow-duration', seconds),
  setSlideshowLoop: loop => ipcRenderer.invoke('set-slideshow-loop', loop),
  onSlideshowData: callback => {
    ipcRenderer.on('slideshow-data', (_event, payload) => callback(payload));
    return () => ipcRenderer.removeAllListeners('slideshow-data');
  },
  onState: callback => {
    ipcRenderer.on('state', (_event, state) => callback(state));
    return () => ipcRenderer.removeAllListeners('state');
  },
  // 读书声激励：主界面开关与状态
  toggleReading: () => ipcRenderer.invoke('toggle-reading'),
  getReadingState: () => ipcRenderer.invoke('get-reading-state'),
});

// 采集窗专用桥：只暴露帧上报与启停事件，绝不暴露任何音频样本读取接口（隐私红线）
contextBridge.exposeInMainWorld('readingApi', {
  sendFrame: metric => ipcRenderer.send('reading-frame', metric),
  sendStatus: status => ipcRenderer.send('reading-status', status),
  onStart: callback => ipcRenderer.on('reading-start', callback),
  onStop: callback => ipcRenderer.on('reading-stop', callback),
});

// 全屏激励台专用桥：只读会话状态与聚合排行，不暴露音频或采集控制
contextBridge.exposeInMainWorld('stageApi', {
  ensureCapture: () => ipcRenderer.invoke('stage-ensure-capture'),
  getSession: () => ipcRenderer.invoke('stage-get-session'),
  getRankings: grain => ipcRenderer.invoke('stage-get-rankings', grain),
  exitStage: () => ipcRenderer.invoke('stage-exit'),
  // 标题栏窗口控制（最小化 / 最大化还原 / 关闭）与窗口状态同步
  windowAction: action => ipcRenderer.invoke('stage-window', action),
  onWindowState: callback => {
    const handler = (_event, s) => callback(s);
    ipcRenderer.on('stage-window-state', handler);
    return () => ipcRenderer.removeListener('stage-window-state', handler);
  },
  // 调试面板：仅数值级遥测与演示控制，不暴露任何音频采集/样本接口
  getTelemetry: () => ipcRenderer.invoke('stage-get-telemetry'),
  toggleDemo: on => ipcRenderer.invoke('stage-toggle-demo', on),
  onSignal: callback => {
    const handler = (_event, payload) => {
      const detail = Object.assign({}, payload || {});
      window.dispatchEvent(new CustomEvent('stage-signal', { detail }));
    };
    ipcRenderer.on('stage-signal', handler);
    return () => ipcRenderer.removeListener('stage-signal', handler);
  },
});
