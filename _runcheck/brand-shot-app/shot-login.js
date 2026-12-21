const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const OUT = path.resolve(__dirname);
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  for (const [name, w, h] of [['shot-login.png', 1000, 900], ['shot-login-narrow.png', 420, 900]]) {
    const win = new BrowserWindow({ width: w, height: h, show: false });
    try {
      await win.loadURL('http://localhost:8080/login');
      await sleep(6000);
      const info = await win.webContents.executeJavaScript(`(function(){
        var l=document.querySelector('.tbs-login');
        return {login:!!l, bodyText:document.body.innerText.slice(0,180),
          mark:!!document.querySelector('.tbs-mark.lg'), sub:(document.querySelector('.tbs-sub')||{}).textContent,
          overflowX:document.documentElement.scrollWidth-innerWidth};
      })()`);
      console.log(name, JSON.stringify(info));
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(OUT, name), img.toPNG());
    } catch (e) { console.log('FAIL', name, e.message); }
    try { win.destroy(); } catch (_) {}
  }
  app.quit();
});
