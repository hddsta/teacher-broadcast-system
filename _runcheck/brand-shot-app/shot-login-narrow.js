const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 420, height: 900, show: false });
  try {
    await win.loadURL('http://localhost:8080/login');
    await sleep(5000);
    const info = await win.webContents.executeJavaScript(`(function(){
      var c=document.querySelector('.tbs-card'), s=document.querySelector('.tbs-sub');
      return {login:!!document.querySelector('.tbs-login'), card:c&&[Math.round(c.getBoundingClientRect().width),Math.round(c.getBoundingClientRect().height)],
        sub:s&&s.textContent, overflowX:document.documentElement.scrollWidth-innerWidth,
        submitH:Math.round((document.querySelector('.tbs-form button[type=submit]')||{getBoundingClientRect:()=>({height:0})}).getBoundingClientRect().height)};
    })()`);
    console.log('NARROW', JSON.stringify(info));
    fs.writeFileSync(path.resolve(__dirname, 'shot-login-narrow.png'), (await win.webContents.capturePage()).toPNG());
  } catch (e) { console.log('FAIL', e.message); }
  app.quit();
});
