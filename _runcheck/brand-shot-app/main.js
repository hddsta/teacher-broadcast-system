const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const CLIENT = path.resolve(__dirname, '..', '..', '教师喊话系统-局域网版', '客户端源码', 'renderer');
const OUT = path.resolve(__dirname);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function shot(name, file, w, h) {
  const win = new BrowserWindow({ width: w, height: h, show: false });
  try {
    await win.loadFile(file);
    await sleep(800);
    const info = await win.webContents.executeJavaScript('({sw:document.documentElement.scrollWidth, sh:document.documentElement.scrollHeight, cw:innerWidth, ch:innerHeight})');
    console.log(name, JSON.stringify(info));
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, name), img.toPNG());
  } catch (e) { console.log('FAIL', name, e.message); }
  try { win.destroy(); } catch (_) {}
}
app.whenReady().then(async () => {
  await shot('shot-setup.png', path.join(CLIENT, 'setup.html'), 640, 600);
  await shot('shot-index.png', path.join(CLIENT, 'index.html'), 820, 260);
  await shot('shot-brand.png', path.resolve(__dirname, '..', '..', 'TBS品牌标识样式.html'), 1000, 900);
  await shot('shot-guide.png', path.resolve(__dirname, '..', '..', '使用指引-各角色操作手册.html'), 1000, 760);
  app.quit();
});
