const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const PAGE = path.join(ROOT, '教师喊话系统-局域网版/客户端源码/renderer/reading-stage.html');
const PRELOAD = path.join(ROOT, '_runcheck/stage-mock-preload.js');
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1366, height: 768, show: true, frame: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: PRELOAD } });
  win.loadFile(PAGE, { query: { grade: '三年级', className: '三年级(2)班' } });
  setTimeout(async () => {
    try {
      const r = await win.webContents.executeJavaScript(`(function(){
        var h1=document.querySelector('h1'), em=h1.querySelector('em');
        var copy=document.querySelector('.hero-copy'), flag=document.getElementById('rewardFlag');
        var wave=document.querySelector('.wave-panel');
        var cr=copy.getBoundingClientRect(), er=em.getBoundingClientRect();
        var fr=flag.getBoundingClientRect(), wr=wave.getBoundingClientRect();
        return { emText:em.textContent, h1Text:h1.innerText,
          copyW:Math.round(cr.width), emW:Math.round(er.width), emScroll:em.scrollWidth,
          emRight:Math.round(er.right), copyRight:Math.round(cr.right),
          fontSize:getComputedStyle(em).fontSize,
          flagTop:Math.round(fr.top), flagBottom:Math.round(fr.bottom), waveTop:Math.round(wr.top),
          flagLeft:Math.round(fr.left), flagRight:Math.round(fr.right), lineRights:[].slice.call(document.querySelectorAll('.motto-line')).map(function(e){return Math.round(e.getBoundingClientRect().right)}), gradColor:getComputedStyle(document.querySelector('.grad')).webkitTextFillColor, metaRect:(function(){var e=document.querySelector('.meta-row').getBoundingClientRect();return [Math.round(e.left),Math.round(e.top),Math.round(e.right),Math.round(e.bottom)]})(), readoutRect:(function(){var e=document.querySelector('.readout').getBoundingClientRect();return [Math.round(e.left),Math.round(e.top),Math.round(e.right),Math.round(e.bottom)]})(), copyCenter:Math.round(cr.left+cr.width/2), heroCenter:Math.round(document.querySelector('.hero').getBoundingClientRect().left+document.querySelector('.hero').getBoundingClientRect().width/2) };
      })()`);
      console.log('[DOM] ' + JSON.stringify(r));
      const ok = r.emText === '为中华之崛起而读书！——周恩来'
        && /朗朗书声，/.test(r.h1Text) && /筑梦前行！/.test(r.h1Text)
        && r.emRight <= r.copyRight + 2 && r.flagBottom <= r.waveTop
        && Math.abs((r.flagLeft + r.flagRight) / 2 - r.heroCenter) < 40 && r.lineRights.every(function(x){return x<=r.copyRight+2}) && r.flagTop >= r.metaRect[3] && r.flagTop >= r.readoutRect[3] && r.flagBottom <= r.waveTop;
      console.log('[CHECK] ' + (ok ? 'PASS' : 'FAIL'));
    } catch (e) { console.log('[ERR] ' + e.message); }
    app.exit(0);
  }, 2600);
});
