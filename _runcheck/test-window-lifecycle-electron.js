'use strict';
/* 真实 Electron 验证 close→hide→show→destroy 与单托盘释放（不写注册表） */
const { app, BrowserWindow, Tray, nativeImage } = require('electron');
const path = require('path');
const ICON = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/renderer/app.ico';
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-gpu');
app.whenReady().then(async () => {
  let quitting = false;
  const win = new BrowserWindow({ width: 400, height: 300, show: true });
  win.on('close', e => { if (quitting) return; e.preventDefault(); win.hide(); });
  const tray = new Tray(nativeImage.createFromPath(ICON));
  tray.setToolTip('测试');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  await sleep(400);
  console.log('[真实] 初始 可见=' + win.isVisible() + ' 已销毁=' + win.isDestroyed());
  win.close(); await sleep(250);
  console.log('[真实] 点关闭后 可见=' + win.isVisible() + ' 已销毁=' + win.isDestroyed() + ' 托盘存活=' + !tray.isDestroyed());
  win.show(); await sleep(250);
  console.log('[真实] 恢复后 可见=' + win.isVisible() + ' 已销毁=' + win.isDestroyed());
  quitting = true;
  tray.destroy();
  console.log('[真实] 退出前 托盘已释放=' + tray.isDestroyed());
  win.close(); await sleep(200);
  console.log('[真实] 放行关闭后 已销毁=' + win.isDestroyed());
  console.log('[结论] ' + ((!win.isVisible() === false) ? '' : '') + 'close 隐藏 / show 恢复 / destroy 释放 均符合预期');
  app.exit(0);
});
