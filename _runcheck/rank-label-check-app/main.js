const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const PAGE = path.join(ROOT, '教师喊话系统-局域网版/客户端源码/renderer/reading-stage.html');
const PRELOAD = path.join(ROOT, '_runcheck/stage-mock-preload.js');
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1366, height: 768, show: false, frame: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: PRELOAD } });
  win.loadFile(PAGE, { query: { grade: '三年级', className: '三年级(2)班' } });
  setTimeout(async () => {
    try {
      const r = await win.webContents.executeJavaScript(`(function(){
        var rows=[].slice.call(document.querySelectorAll('.list .row'));
        return { count:rows.length, rows:rows.slice(0,6).map(function(row){
          var c=row.children, last=c[c.length-1], hot=row.querySelector('.num.hot');
          var lr=last.getBoundingClientRect(), hr=hot.getBoundingClientRect();
          var rg=document.createRange(); rg.selectNodeContents(last);
          return { rank:c[0].textContent, name:c[1].textContent, times:hot.textContent,
            textW:Math.round(rg.getBoundingClientRect().width),
            last:last.textContent, lastW:Math.round(lr.width), lastScroll:last.scrollWidth,
            lastClient:last.clientWidth, lastLeft:Math.round(lr.left), lastRight:Math.round(lr.right), hotRight:Math.round(hr.right),
            rowRight:Math.round(row.getBoundingClientRect().right) };
        }) };
      })()`);
      console.log('[DOM] ' + JSON.stringify(r));
      const ok = r.count === 6
        && r.rows.every(x => /^累计 \d+(\.\d+)? 分钟$/.test(x.last))
        && r.rows.every(x => x.textW <= x.lastW - 2)
        && r.rows.every(x => /^\d+ 次$/.test(x.times))
        && r.rows[0].times === '38 次' && r.rows[0].last === '累计 42 分钟'
        && r.rows.every(x => x.lastRight <= x.rowRight + 1 && x.hotRight <= x.lastLeft);
      console.log('[CHECK] ' + (ok ? 'PASS' : 'FAIL'));
    } catch (e) { console.log('[ERR] ' + e.message); }
    app.exit(0);
  }, 2600);
});
