'use strict';
/* 手机端 App 式四入口回归：真实 127.0.0.1:8080，三角色 × 多尺寸 + 桌面/admin 不受影响 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版';
const OUT = path.join(ROOT, '_runcheck', 'mobile-check');
const DB = path.join(ROOT, '教师喊话系统-局域网版', 'server', 'data', 'db.json');
const BASE = 'http://127.0.0.1:8080';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
function toUser(r) {
  return { id: r.id, username: r.username, password: r.password_hash,
    displayName: r.display_name, role: r.role, managedGrade: r.managed_grade || '',
    permissions: r.permissions || [], school: r.school || '', schoolId: r.school_id || '',
    grade: r.grade || '', gradeId: r.grade_id || '', subject: r.subject || '',
    notes: r.notes || '', status: r.status || 'active', disableReason: r.disable_reason || '',
    createdAt: r.created_at, lastLoginAt: r.last_login_at || '' };
}
const USERS = {
  head: toUser(db.users.find(u => u.role === 'head_teacher')),
  grade: toUser(db.users.find(u => u.role === 'grade_leader')),
  teacher: toUser(db.users.find(u => u.role === 'teacher')),
  admin: toUser(db.users.find(u => u.role === 'admin')),
};

app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

let fails = 0;
function check(name, ok, detail) {
  if (!ok) fails++;
  console.log('[' + (ok ? 'PASS' : 'FAIL') + '] ' + name + (detail === undefined ? '' : ' → ' + JSON.stringify(detail)));
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 375, height: 812, show: true, x: -3200, y: -3200,
    backgroundColor: '#ffffff', webPreferences: { backgroundThrottling: false } });
  const wc = win.webContents;
  let jsErrors = 0;
  wc.on('console-message', (_e, lvl, msg) => { if (lvl === 3) { jsErrors++; console.log('[JS-ERROR] ' + msg.slice(0, 200)); } });

  async function setUser(role) {
    await wc.executeJavaScript('sessionStorage.setItem("tts_current_user", '
      + JSON.stringify(JSON.stringify(USERS[role])) + ')');
  }
  async function load(role, route, w, h) {
    await win.setBounds({ width: w, height: h, x: -3200, y: -3200 });
    await wc.loadURL(BASE + route);
    await sleep(350);
    await setUser(role);
    await wc.loadURL(BASE + route);
    await sleep(2000);
  }
  async function probe() {
    return wc.executeJavaScript(`(function(){
      const vis=e=>!!e && e.offsetParent!==null;
      const bar=document.querySelector('.tbs-mobile-tabbar');
      const tabs=[...document.querySelectorAll('.tbs-mobile-tab')].map(a=>({
        text:a.textContent.replace(/\\s+/g,' ').trim(), active:a.classList.contains('is-active'),
        display:getComputedStyle(a).display }));
      const h=document.querySelector('header');
      const burger=document.querySelector('header button.lg\\\\:hidden');
      const inbox=[...document.querySelectorAll('header a')].find(a=>a.getAttribute('href')==='/teacher/inbox');
      const status=document.querySelector('header .tbs-status');
      return {
        w:window.innerWidth,
        overflow:document.documentElement.scrollWidth-window.innerWidth,
        appFlag:document.querySelector('[data-mobile-app]')?.getAttribute('data-mobile-app')||null,
        barExists:!!bar, barDisplay:bar?getComputedStyle(bar).display:null,
        tabs, title:h?h.querySelector('h1')?.innerText.replace(/\\s+/g,' ').trim():null,
        burgerVisible:vis(burger), inboxVisible:vis(inbox), statusVisible:vis(status),
        gridGaps:[...document.querySelectorAll('.ip-grid')].slice(0,2).map(g=>getComputedStyle(g).gridTemplateColumns),
        styleInjected:[...document.querySelectorAll('style')].some(x=>x.textContent.includes('tbs-mobile-tabbar'))
      };
    })()`);
  }
  async function shot(name) {
    const img = await wc.capturePage();
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
  }

  try {
    // 1) 三角色 375px：四入口存在、其余隐藏
    for (const role of ['head', 'grade', 'teacher']) {
      await load(role, '/teacher/send', 375, 812);
      const p = await probe();
      check(role + ' 手机端启用 App 壳', p.appFlag === '1', p.appFlag);
      check(role + ' 底部四入口可见', p.barDisplay === 'grid' && p.tabs.length === 4,
        { display: p.barDisplay, tabs: p.tabs.map(t => t.text) });
      check(role + ' 四入口文案正确', p.tabs.map(t => t.text).join('|') === '发消息|发文件|布置作业|个人中心',
        p.tabs.map(t => t.text));
      check(role + ' 汉堡/收件箱/在线已隐藏', !p.burgerVisible && !p.inboxVisible && !p.statusVisible,
        { burger: p.burgerVisible, inbox: p.inboxVisible, status: p.statusVisible });
      check(role + ' 无横向溢出', p.overflow <= 0, p.overflow);
      check(role + ' 标题为短标题', p.title === '发消息', p.title);
      check(role + ' 样式已注入', p.styleInjected, p.styleInjected);
      if (role === 'head') await shot('11-head-send-375-after');
      if (role === 'grade') await shot('12-grade-send-375-after');
      if (role === 'teacher') await shot('13-teacher-send-375-after');
    }

    // 2) 点击 tab 跳转 + 选中态
    await load('head', '/teacher/send', 375, 812);
    await wc.executeJavaScript(`([...document.querySelectorAll('.tbs-mobile-tab')]
      .find(a=>a.textContent.includes('布置作业'))||{}).click?.()`);
    await sleep(1600);
    const afterClick = await probe();
    check('点击布置作业跳转', wc.getURL().endsWith('/teacher/homework'), wc.getURL());
    check('跳转后选中态正确', afterClick.tabs.filter(t => t.active).map(t => t.text).join() === '布置作业',
      afterClick.tabs.filter(t => t.active).map(t => t.text));
    check('跳转后标题正确', afterClick.title === '布置作业', afterClick.title);
    await shot('14-homework-375-after');

    // 3) 个人中心入口
    await wc.executeJavaScript(`([...document.querySelectorAll('.tbs-mobile-tab')]
      .find(a=>a.textContent.includes('个人中心'))||{}).click?.()`);
    await sleep(1600);
    const prof = await probe();
    check('个人中心入口可跳转', wc.getURL().endsWith('/profile'), wc.getURL());
    check('个人中心选中态', prof.tabs.filter(t => t.active).map(t => t.text).join() === '个人中心',
      prof.tabs.filter(t => t.active).map(t => t.text));
    await shot('15-profile-375-after');

    // 4) 不同屏幕尺寸
    for (const [w, h, tag] of [[320, 700, '320'], [414, 896, '414'], [768, 900, '768']]) {
      await load('head', '/teacher/send', w, h);
      const p = await probe();
      check(w + 'px 无横向溢出', p.overflow <= 0, p.overflow);
      if (w < 768) {
        check(w + 'px 底部四入口显示', p.barDisplay === 'grid' && p.tabs.length === 4, p.barDisplay);
        check(w + 'px 单列内容', !p.gridGaps.some(g => g && g.split(' ').length > 1), p.gridGaps);
      } else {
        check('768px 为平板：不显示底部入口', p.barDisplay !== 'grid', p.barDisplay);
        check('768px 汉堡菜单仍在', p.burgerVisible === true, p.burgerVisible);
      }
      if (w === 320) await shot('16-send-320-after');
      if (w === 414) await shot('17-send-414-after');
    }

    // 5) 桌面端 1440：教师布局不受影响
    await load('head', '/teacher/send', 1440, 900);
    const desk = await probe();
    check('桌面端底部入口已隐藏', desk.barDisplay === 'none', desk.barDisplay);
    check('桌面端收件箱/在线保留', desk.inboxVisible && desk.statusVisible,
      { inbox: desk.inboxVisible, status: desk.statusVisible });
    check('桌面端标题为原标签', desk.title === '发送消息', desk.title);
    await shot('18-send-1440-after');

    // 6) admin 手机端不受影响
    await load('admin', '/teacher/send', 375, 812);
    const adm = await probe();
    check('admin 手机端不启用 App 壳', adm.appFlag === null, adm.appFlag);
    check('admin 手机端保留原导航', adm.burgerVisible && adm.inboxVisible && adm.statusVisible,
      { burger: adm.burgerVisible, inbox: adm.inboxVisible, status: adm.statusVisible });
    check('admin 无底部四入口', !adm.barExists, adm.barExists);
    await shot('19-admin-send-375-after');

    check('全程 JS 错误为 0', jsErrors === 0, jsErrors);
  } catch (e) { console.log('[FATAL] ' + e.stack); fails++; }
  console.log('[汇总] 失败项=' + fails);
  app.exit(fails ? 1 : 0);
});
