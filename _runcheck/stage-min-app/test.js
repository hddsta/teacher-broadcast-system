const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');

const CLIENT = path.join('F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码');
const RENDERER = path.join(CLIENT, 'renderer');
const { createReadingEngine } = require(path.join(CLIENT, 'src', 'reading.js'));

const wait = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  try {
    const engine = createReadingEngine({
      BrowserWindow, ipcMain, RENDERER,
      getConfig: () => ({ serverUrl: '', classroomId: 'c1', classroomName: '三(2)班', readingGrade: '三年级', readingAutoEnabled: false, readingCal: 90 }),
      api: async () => ({}),
      log: m => console.log('[LOG]', m),
      onStateChange: () => {},
    });
    engine.start();
    const opened = engine.showStage();
    console.log('[T] opened=' + opened);
    await wait(1400);
    const win = BrowserWindow.getAllWindows().find(w => w.getTitle().indexOf('激励台') >= 0);
    if (!win) { console.log('[T] FAIL: stage window not found'); app.exit(1); return; }
    console.log('[T] initial fullscreen=' + win.isFullScreen() + ' minimized=' + win.isMinimized() + ' visible=' + win.isVisible());

    // 模拟 main.js stage-window 的 minimize 分支（异步等待离开全屏后再 minimize）
    engine.noteStageMinimized(win.isFullScreen());
    win.setSkipTaskbar(false);
    if (win.isFullScreen()) {
      await new Promise(resolve => {
        let done = false;
        const finish = () => { if (done) return; done = true; setTimeout(() => { try { win.minimize(); } catch (_) {} resolve(); }, 80); };
        win.once('leave-full-screen', finish);
        win.setFullScreen(false);
        setTimeout(finish, 500);
      });
    } else {
      win.minimize();
    }
    await wait(800);
    console.log('[T] after-minimize minimized=' + win.isMinimized() + ' stateMin=' + engine.getState().stageMinimized + ' visible=' + win.isVisible());

    const restored = engine.showStage();
    await wait(900);
    console.log('[T] after-restore result=' + restored + ' minimized=' + win.isMinimized() + ' fullscreen=' + win.isFullScreen() + ' visible=' + win.isVisible() + ' stateMin=' + engine.getState().stageMinimized);

    const pass = opened && restored && !win.isMinimized() && win.isFullScreen() && win.isVisible() && !engine.getState().stageMinimized;
    console.log('[T] RESULT=' + (pass ? 'PASS' : 'FAIL'));
    engine.dispose();
    app.exit(pass ? 0 : 1);
  } catch (e) {
    console.log('[T] ERROR ' + e.message + '\n' + e.stack);
    app.exit(1);
  }
});
