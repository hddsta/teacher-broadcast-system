const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const OUT = path.resolve(__dirname);
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1000, height: 760, show: false });
  await win.loadFile(path.resolve(__dirname, '..', '..', '使用指引-各角色操作手册.html'));
  await sleep(700);
  const info = await win.webContents.executeJavaScript(`(function(){
    var m=document.querySelector('.tbs-mark.lg').getBoundingClientRect();
    var f=document.querySelector('.tbs-mark.sm').getBoundingClientRect();
    return {mark:[Math.round(m.width),Math.round(m.height)], footMark:[Math.round(f.width),Math.round(f.height)],
      overflow:document.documentElement.scrollWidth-innerWidth, font:getComputedStyle(document.querySelector('.tbs-mark.lg')).fontFamily};
  })()`);
  console.log(JSON.stringify(info));
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(OUT, 'shot-guide.png'), img.toPNG());
  app.quit();
});
