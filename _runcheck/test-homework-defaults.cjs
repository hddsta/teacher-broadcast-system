'use strict';
// 验证：布置作业页默认带出当前教师的任教学科与姓名，且仍可手动修改
const { chromium } = require('../app-bwew51emjuo1/node_modules/playwright');

const BASE = 'http://127.0.0.1:8080';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

// 前端格式的用户（camelCase），对应 db 中的 js01：teacher / 英语 / display_name=adf
const frontUser = {
  id: 'mxihy8gwtx0jzf80jfq',
  username: 'js01',
  role: 'teacher',
  displayName: 'adf',
  school: '示例中学',
  school_id: 'mxihtbso5wytraivkur',
  grade: '高一A级',
  grade_id: 'mxihtn7800vr9dq8u2sw',
  subject: '英语',
  notes: '',
  status: 'active',
  permissions: ['send_message', 'manage_classroom', 'view_own_messages', 'bulk_message', 'search_message', 'delete_message'],
  createdAt: '2026-12-11T04:39:29.120Z',
  lastLoginAt: '2026-12-14T02:36:47.252Z',
};

(async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  // 先访问站点写入 sessionStorage，再注入会话
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(u => sessionStorage.setItem('tts_current_user', JSON.stringify(u)), frontUser);
  await page.goto(BASE + '/teacher/homework', { waitUntil: 'networkidle' });

  // 等表单渲染
  await page.waitForSelector('select', { timeout: 15000 });

  const subjectValue = await page.locator('select').first().inputValue();
  const teacherValue = await page.locator('input[placeholder="老师姓名"]').inputValue();

  console.log('学科 select 默认值 :', JSON.stringify(subjectValue));
  console.log('布置老师 input 默认值:', JSON.stringify(teacherValue));

  const results = [];
  results.push(['学科默认=任教学科(英语)', subjectValue === '英语']);
  results.push(['布置老师默认=本人姓名(adf)', teacherValue === 'adf']);

  // 手动修改仍生效
  await page.locator('select').first().selectOption({ label: '数学' });
  const subjectAfter = await page.locator('select').first().inputValue();
  results.push(['学科仍可手动修改', subjectAfter === '数学']);

  await page.locator('input[placeholder="老师姓名"]').fill('张老师');
  const teacherAfter = await page.locator('input[placeholder="老师姓名"]').inputValue();
  results.push(['布置老师仍可手动修改', teacherAfter === '张老师']);

  // 重置按钮应恢复默认
  const resetBtn = page.getByRole('button', { name: /重置/ });
  if (await resetBtn.count()) {
    await resetBtn.first().click();
    await page.waitForTimeout(150);
    const subjectReset = await page.locator('select').first().inputValue();
    const teacherReset = await page.locator('input[placeholder="老师姓名"]').inputValue();
    results.push(['重置后学科恢复默认', subjectReset === '英语']);
    results.push(['重置后老师恢复默认', teacherReset === 'adf']);
  }

  console.log('--- 结果 ---');
  let pass = true;
  for (const [name, ok] of results) {
    console.log((ok ? '  [OK]   ' : '  [FAIL] ') + name);
    if (!ok) pass = false;
  }
  if (errors.length) {
    console.log('页面错误:', errors.slice(0, 3));
    pass = false;
  }
  console.log(pass ? '全部通过' : '存在失败项');

  await browser.close();
  process.exit(pass ? 0 : 1);
})().catch(e => { console.error('执行异常:', e); process.exit(2); });
