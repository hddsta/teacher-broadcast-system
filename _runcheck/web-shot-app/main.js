const { app, BrowserWindow } = require('electron');
const fs = require('fs');
app.commandLine.appendSwitch('disable-gpu');
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1440, height: 900, show: true, webPreferences: { nodeIntegration: false } });
  const errs = [];
  win.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) errs.push(msg); });
  win.webContents.on('did-fail-load', (_e, code, desc, url) => console.log('[FAIL] ' + code + ' ' + desc + ' ' + url));
  win.loadURL('http://127.0.0.1:8080/admin/permissions').then(() => {
    console.log('[LOAD] ok');
  }).catch(e => console.log('[LOADERR] ' + e.message));
  setTimeout(async () => {
    try {
      const s = await win.webContents.executeJavaScript('({title:document.title, bodyLen:(document.body.innerText||"").trim().length, text:(document.body.innerText||"").trim().slice(0,200), url:location.href})');
      console.log('[PAGE] ' + JSON.stringify(s));
      const img = await win.webContents.capturePage();
      fs.writeFileSync('F:/222222/教师喊话系统/教师喊话系统-读书声集成版/_runcheck/web-shot.png', img.toPNG());
      console.log('[ERRORS] ' + JSON.stringify(errs.slice(0, 8)));
    } catch (e) { console.log('[EXEC-ERR] ' + e.message); }
    app.exit(0);
  }, 3500);
});
