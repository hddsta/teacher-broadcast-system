'use strict';
/* 文档截图专用：真实客户端 renderer 页面 + 由主进程注入的真实业务数据。
   只替换 IPC 数据来源，不改动任何客户端 HTML/CSS，保证截图即真实界面。 */
const { contextBridge, ipcRenderer } = require('electron');

const noop = () => {};
const ok = () => Promise.resolve({ ok: true });
contextBridge.exposeInMainWorld('clientApi', {
  getState: () => ipcRenderer.invoke('__shot-state'),
  onState: () => noop,
  bind: ok, unbind: ok, rebind: ok, closeNotify: ok, closeToast: ok, speechDone: noop,
  onTimetable: callback => {
    ipcRenderer.on('timetable', (_event, rows) => callback(rows));
    return noop;
  }, hideTimetable: noop,
  toggleTimetable: ok, toggleTimetablePassthrough: ok,
  pickFileDir: ok, setFileDir: ok, openFileDir: ok, openReceivedFile: ok,
  retryFile: ok, clearFileHistory: ok, deleteReceivedFile: ok,
  deleteRecent: ok, clearRecent: ok,
  openSlideshow: ok, closeSlideshow: ok,
  getSlideshowDuration: () => Promise.resolve({ duration: 15 }),
  setSlideshowDuration: ok, setSlideshowLoop: ok,
  onSlideshowData: callback => {
    ipcRenderer.on('slideshow-data', (_event, payload) => callback(payload));
    return noop;
  },
  toggleReading: ok, getReadingState: ok,
});
