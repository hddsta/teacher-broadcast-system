// 用户使用声明数据链路回归测试：
// 验证 REST 数字列 eq 过滤（id=eq.1）兼容字符串参数，且 /terms 与 /admin/terms 正常展示内容
const BASE = process.env.TERMS_TEST_BASE || 'http://127.0.0.1:8080';
const { chromium } = require('../app-bwew51emjuo1/node_modules/playwright');

async function main() {
  let pass = 0, fail = 0;
  const check = (name, ok) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
    ok ? pass++ : fail++;
  };

  const res = await fetch(`${BASE}/rest/v1/user_terms?select=*&id=eq.1`);
  const rows = await res.json();
  check('REST id=eq.1 返回 1 条声明记录', res.status === 200 && rows.length === 1 && rows[0].id === 1);
  check('声明正文非空且含密码保管条款', !!rows[0].content && rows[0].content.includes('密码由本人妥善保管'));
  check('声明正文含后果自负条款', rows[0].content.includes('自行承担'));

  const browser = await chromium.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
  });
  const ctx = await browser.newContext();
  const p = await ctx.newPage();

  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const link = p.locator('a[href="/terms"]');
  check('登录页存在用户使用声明链接', await link.count() === 1);
  const [np] = await Promise.all([ctx.waitForEvent('page'), link.first().click()]);
  await np.waitForLoadState('networkidle');
  await np.waitForTimeout(300);
  const termText = (await np.locator('main').innerText()).replace(/\s+/g, ' ');
  check('登录页链接打开的声明页显示正文', termText.includes('密码由本人妥善保管') && !termText.includes('暂无使用声明内容'));

  await p.evaluate(u => sessionStorage.setItem('tts_current_user', JSON.stringify(u)), {
    id: 'u_admin_0001', username: 'admin', role: 'admin', displayName: '系统管理员',
    status: 'active', permissions: ['manage_all_classrooms'],
  });
  await p.goto(`${BASE}/admin/terms`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  const val = await p.locator('textarea').inputValue();
  check('后台编辑框正确加载声明正文', val.length > 100 && val.includes('密码由本人妥善保管'));

  const [pp] = await Promise.all([ctx.waitForEvent('page'), p.locator('a[href="/terms"]').click()]);
  await pp.waitForLoadState('networkidle');
  await pp.waitForTimeout(300);
  const previewText = (await pp.locator('main').innerText()).replace(/\s+/g, ' ');
  check('后台预览声明页面显示正文', previewText.includes('密码由本人妥善保管'));

  await browser.close();
  console.log(`\n结果: ${pass}/${pass + fail} 通过`);
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
