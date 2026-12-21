'use strict';
// 真实 Electron 采集链路诊断：不改交付代码，只观察隐藏采集窗是否发帧、电平范围、设备列表。
module.paths.unshift('F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/node_modules');
const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('node:path');

const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码';
const RENDERER = path.join(ROOT, 'renderer');
const PRELOAD = path.join(ROOT, 'src', 'preload.js');

try {
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.commandLine.appendSwitch('disable-background-timer-throttling');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
} catch (e) {}

let frames = 0, min = 1e9, max = -1e9, lastDbfs = -120, firstAt = 0, lastAt = 0;
const statuses = [];

app.whenReady().then(() => {
  try {
    session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
      console.log('[PERM] ' + permission);
      callback(permission === 'media');
    });
  } catch (e) { console.log('[PERM-ERR] ' + e.message); }

  ipcMain.on('reading-frame', (_e, m) => {
    const d = Number(m && m.dbfs);
    if (!isFinite(d)) return;
    frames++;
    if (!firstAt) firstAt = Date.now();
    lastAt = Date.now();
    lastDbfs = d;
    if (d < min) min = d;
    if (d > max) max = d;
  });
  ipcMain.on('reading-status', (_e, s) => {
    statuses.push(s);
    console.log('[STATUS] ' + JSON.stringify(s));
  });

  const win = new BrowserWindow({
    width: 1, height: 1, show: false, frame: false,
    webPreferences: {
      nodeIntegration: false, contextIsolation: true,
      backgroundThrottling: false, preload: PRELOAD,
    },
  });
  win.webContents.on('did-finish-load', () => {
    console.log('[LOAD] did-finish-load');
    win.webContents.send('reading-start');
    // 独立探测：设备列表 + 一次 getUserMedia 的轨道状态/采样率/AudioContext 状态
    win.webContents.executeJavaScript(`
      (async function(){
        var out = { ua: navigator.userAgent, devices: [], err: '' };
        try {
          var ds = await navigator.mediaDevices.enumerateDevices();
          out.devices = ds.map(function(d){ return d.kind + '|' + d.label + '|' + d.deviceId.slice(0,8); });
          var s = await navigator.mediaDevices.getUserMedia({ audio: true });
          var t = s.getAudioTracks()[0];
          out.track = { label: t && t.label, muted: t && t.muted, readyState: t && t.readyState,
                        settings: t && t.getSettings ? t.getSettings() : null };
          var AC = window.AudioContext || window.webkitAudioContext;
          var c = new AC();
          out.ctxState = c.state; out.sampleRate = c.sampleRate;
          var a = c.createAnalyser(); a.fftSize = 2048;
          c.createMediaStreamSource(s).connect(a);
          var g = c.createGain(); g.gain.value = 0; a.connect(g); g.connect(c.destination);
          var b = new Float32Array(a.fftSize);
          await new Promise(function(r){ setTimeout(r, 600); });
          a.getFloatTimeDomainData(b);
          var sum = 0, peak = 0;
          for (var i=0;i<b.length;i++){ sum += b[i]*b[i]; if (Math.abs(b[i])>peak) peak=Math.abs(b[i]); }
          out.probeRms = Math.sqrt(sum/b.length); out.probePeak = peak;
          out.probeDbfs = out.probeRms>0 ? 20*Math.log10(out.probeRms) : -120;
          s.getTracks().forEach(function(x){ x.stop(); });
          c.close();
        } catch(e) { out.err = (e && e.name ? e.name + ': ' : '') + (e && e.message ? e.message : String(e)); }
        return out;
      })()
    `).then(r => console.log('[PROBE] ' + JSON.stringify(r, null, 2)))
      .catch(e => console.log('[PROBE-ERR] ' + e.message));
  });
  win.webContents.on('console-message', (_e, level, msg) => console.log('[PAGE:' + level + '] ' + msg));
  win.loadFile(path.join(RENDERER, 'reading-capture.html'));

  setTimeout(() => {
    console.log('[RESULT] frames=' + frames + ' min=' + (min === 1e9 ? 'n/a' : min.toFixed(1)) +
      ' max=' + (max === -1e9 ? 'n/a' : max.toFixed(1)) + ' last=' + lastDbfs.toFixed(1) +
      ' span=' + (lastAt && firstAt ? ((lastAt - firstAt) / 1000).toFixed(1) + 's' : 'n/a') +
      ' fps=' + (lastAt && firstAt ? (frames / ((lastAt - firstAt) / 1000)).toFixed(1) : '0') +
      ' statuses=' + JSON.stringify(statuses));
    app.exit(0);
  }, 9000);
});
