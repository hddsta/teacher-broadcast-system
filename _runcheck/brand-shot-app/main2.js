const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const OUT = path.resolve(__dirname);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function shot(name, file, w, h) {
  const win = new BrowserWindow({ width: w, height: h, show: false });
  try {
    await win.loadFile(file);
    await sleep(700);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, name), img.toPNG());
    console.log('OK', name);
  } catch (e) { console.log('FAIL', name, e.message); }
  try { win.destroy(); } catch (_) {}
}
app.whenReady().then(async () => {
  await shot('shot-brand.png', path.resolve(__dirname, '..', '..', 'TBS品牌标识样式.html'), 1000, 1000);
  await shot('shot-guide.png', path.resolve(__dirname, '..', '..', '使用指引-各角色操作手册.html'), 1000, 760);
  app.quit();
});
