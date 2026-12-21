'use strict';
// 真实 Electron 渲染新版激励台并截图（只做视觉走查，不进交付包）
module.paths.unshift('F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/node_modules');
const { app, BrowserWindow, ipcMain, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const PAGE = path.join(ROOT, '教师喊话系统-局域网版/客户端源码/renderer/reading-stage.html');
const PRELOAD = path.join(ROOT, '_runcheck/stage-mock-preload.js');
const args = process.argv.filter(a => /^\d+$/.test(a));
const W = Number(args[0]) || 1920, H = Number(args[1]) || 1080;
const OUT = path.join(ROOT, '_runcheck', 'stage-shot-' + W + 'x' + H + '.png');

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: W, height: H, show: true, frame: false,
    resizable: true, movable: true, minimizable: true, maximizable: true,
    backgroundColor: '#0c0b0a',
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: PRELOAD },
  });

  // 与 main.js 的 stage-window 同一套逻辑（用于实测窗口 API 行为）
  ipcMain.handle('stage-window', (event, action) => {
    const w = BrowserWindow.fromWebContents(event.sender);
    if (!w || w.isDestroyed()) return { ok: false };
    const push = () => { try { w.webContents.send('stage-window-state', { fullscreen: w.isFullScreen(), maximized: w.isMaximized() }); } catch (_) {} };
    console.log('[WIN] action=' + action + ' fullscreen=' + w.isFullScreen() + ' maximized=' + w.isMaximized());
    try {
      if (action === 'minimize') {
        if (w.isFullScreen()) w.setFullScreen(false);
        w.minimize();
        return { ok: true };
      }
      if (action === 'maximize') {
        if (w.isFullScreen() || w.isMaximized()) {
          if (w.isFullScreen()) w.setFullScreen(false);
          if (w.isMaximized()) w.unmaximize();
          const wa = screen.getPrimaryDisplay().workAreaSize;
          const nw = Math.min(1600, Math.max(960, Math.round(wa.width * 0.86)));
          const nh = Math.min(920, Math.max(600, Math.round(wa.height * 0.86)));
          w.setSize(nw, nh); w.center();
        } else {
          w.maximize();
        }
        push();
        return { ok: true };
      }
      if (action === 'close') { w.close(); return { ok: true }; }
    } catch (e) { return { ok: false, error: e.message }; }
    return { ok: false };
  });

  if (process.argv.indexOf('wintest') >= 0) {
    win.webContents.on('did-finish-load', async () => {
      console.log('[WIN] loaded begin=' + JSON.stringify(win.getBounds()));
      await new Promise(r => setTimeout(r, 900));
      const click = id => win.webContents.executeJavaScript('document.getElementById("' + id + '").click()');
      await click('btnWinMax');
      await new Promise(r => setTimeout(r, 700));
      console.log('[WIN] afterMax1 max=' + win.isMaximized() + ' fs=' + win.isFullScreen() + ' bounds=' + JSON.stringify(win.getBounds()) +
        ' mode=' + await win.webContents.executeJavaScript('document.getElementById("btnWinMax").getAttribute("data-mode")'));
      await click('btnWinMax');
      await new Promise(r => setTimeout(r, 700));
      console.log('[WIN] afterMax2 max=' + win.isMaximized() + ' fs=' + win.isFullScreen() + ' bounds=' + JSON.stringify(win.getBounds()) +
        ' mode=' + await win.webContents.executeJavaScript('document.getElementById("btnWinMax").getAttribute("data-mode")'));
      await click('btnWinMin');
      await new Promise(r => setTimeout(r, 600));
      console.log('[WIN] afterMin minimized=' + win.isMinimized());
      app.exit(0);
    });
  }
  const errors = [];
  win.webContents.on('console-message', (_e, level, msg) => {
    if (level >= 2) errors.push(msg);
    console.log('[PAGE:' + level + '] ' + msg);
  });
  win.loadFile(PAGE, { query: { grade: '三年级', className: '三年级(2)班' } });
  if (process.argv.indexOf('wintest') < 0) {
    setTimeout(async () => {
      try {
        if (process.argv.indexOf('flagtest') >= 0) {
          await win.webContents.executeJavaScript('(function(){var f=document.getElementById("rewardFlag");f.textContent="读书声 +1 · 读书声响亮，继续保持！";f.classList.add("show");})()');
          await new Promise(r => setTimeout(r, 900));
        }
        const img = await win.webContents.capturePage();
        fs.writeFileSync(OUT, img.toPNG());
        console.log('[SHOT] ' + OUT + ' bytes=' + img.toPNG().length + ' errors=' + errors.length);
      } catch (e) { console.log('[SHOT-ERR] ' + e.message); }
      app.exit(0);
    }, 2200);
  }
});
