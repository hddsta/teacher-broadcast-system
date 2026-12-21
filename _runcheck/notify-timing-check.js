'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码';
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-gpu');
app.whenReady().then(() => {
  const t0 = Date.now();
  const win = new BrowserWindow({ width: 900, height: 600, show: false, backgroundColor: '#0c0b0a',
    webPreferences: { nodeIntegration: false, contextIsolation: true } });
  const data = encodeURIComponent(JSON.stringify({ kind: 'message', sender: '测试老师',
    content: '请张三同学下课后到老师办公室来。', mode: 'urgent', duration: 20 }));
  let done = false;
  const report = (via, at) => {
    if (done) return; done = true;
    win.webContents.executeJavaScript("document.getElementById('text').textContent")
      .then(text => { console.log('[结果] 触发方式=' + via + ' 耗时=' + at + 'ms 显示时正文已就绪=' + (text === '请张三同学下课后到老师办公室来。') + ' 文本=' + JSON.stringify(text)); app.exit(0); });
  };
  win.once('ready-to-show', () => report('ready-to-show', Date.now() - t0));
  win.webContents.once('did-finish-load', () => { if (!done) report('did-finish-load', Date.now() - t0); });
  setTimeout(() => { if (!done) report('兜底超时', Date.now() - t0); }, 1200);
  win.loadFile(path.join(ROOT, 'renderer', 'notify.html'), { query: { data } });
});
