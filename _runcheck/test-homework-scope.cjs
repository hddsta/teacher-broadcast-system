'use strict';
// 验证：作业布置页清单按当前登录老师归属隔离（查询层 + 展示层），无匹配时显示空状态
// 使用路由拦截注入只读模拟作业数据，不修改真实 db.json
const { chromium } = require('../app-bwew51emjuo1/node_modules/playwright');

const BASE = 'http://127.0.0.1:8099';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const mockHomework = [];
const TEACHERS = [
  { id: 'teacher_A', name: '张老师', count: 12 },
  { id: 'teacher_B', name: '李老师', count: 7 },
  { id: 'teacher_C', name: '王老师', count: 0 },
];
for (const t of TEACHERS) {
  for (let i = 1; i <= t.count; i++) {
    mockHomework.push({
      id: `hw_${t.id}_${i}`,
      teacher_id: t.id,
      teacher_name: t.name,
      subject: '语文',
      content: `${t.name}的专属作业内容_${i}`,
      classroom_ids: [],
      classroom_names: ['高一A1'],
      receive_date: '2026-12-25',
      status: 'sent',
      sent_at: '2026-12-25T02:00:00.000Z',
      scheduled_at: null,
      created_at: `2026-12-25T01:${String(i).padStart(2, '0')}:00.000Z`,
    });
  }
}

function makeUser(t) {
  return {
    id: t.id,
    username: t.id,
    role: 'teacher',
    displayName: t.name,
    school: '示例中学',
    school_id: '',
    grade: '高一A级',
    grade_id: '',
    subject: '语文',
    notes: '',
    status: 'active',
    permissions: ['send_message', 'manage_classroom'],
    createdAt: '2026-12-10T06:30:21.999Z',
    lastLoginAt: '2026-12-25T02:00:00.000Z',
  };
}

(async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  const results = [];
  let allErrors = [];

  for (const t of TEACHERS) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const homeworkQueries = [];
    page.on('pageerror', e => allErrors.push(String(e)));

    await page.route('**/rest/v1/homework*', async route => {
      if (route.request().method() === 'GET') {
        const url = route.request().url();
        const m = url.match(/teacher_id=eq\.([^&]+)/);
        const scopedId = m ? decodeURIComponent(m[1]) : null;
        homeworkQueries.push(scopedId);
        const rows = scopedId ? mockHomework.filter(h => h.teacher_id === scopedId) : mockHomework;
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
      } else {
        await route.continue();
      }
    });
    await page.route('**/rest/v1/classrooms*', async route => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      } else await route.continue();
    });

    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(u => sessionStorage.setItem('tts_current_user', JSON.stringify(u)), makeUser(t));
    await page.goto(BASE + '/teacher/homework', { waitUntil: 'networkidle' });
    await page.waitForSelector('.hw-panel-note', { timeout: 15000 });
    await page.waitForTimeout(400);

    const note = (await page.locator('.hw-panel-note').last().textContent()).trim();
    const expectedNote = `共 ${t.count} 条 · 待发送 0`;
    const scopedQuery = homeworkQueries.includes(t.id);
    const ownMarkers = mockHomework.filter(h => h.teacher_id === t.id).map(h => h.content);
    const otherMarkers = mockHomework.filter(h => h.teacher_id !== t.id).map(h => h.content);
    const bodyText = await page.locator('.hw-app').innerText();
    const cardTexts = await page.locator('.hw-card .hw-content').allTextContents();
    const ownVisible = t.count === 0
      ? cardTexts.length === 0
      : (cardTexts.length > 0 && cardTexts.every(c => c.includes(`${t.name}的专属作业内容`)));
    const otherLeaked = otherMarkers.some(m => bodyText.includes(m));
    const toggleExists = await page.getByText('只看我布置的').count();

    results.push([`${t.name}：数据查询带 teacher_id 归属条件`, scopedQuery]);
    results.push([`${t.name}：清单条数与归属一致（${t.count} 条）`, note === expectedNote]);
    results.push([`${t.name}：仅展示本人作业且无他人记录`, ownVisible && !otherLeaked]);
    results.push([`${t.name}：无越权开关可关闭隔离`, toggleExists === 0]);

    if (t.count === 0) {
      results.push(['无匹配记录时显示空状态', (await page.getByText('暂无我布置的作业记录').count()) === 1 && (await page.locator('.hw-card').count()) === 0]);
    } else {
      // 翻到下一页也不得出现其他老师的记录
      const nextBtn = page.getByRole('button', { name: /下一页/ });
      if (await nextBtn.count() && await nextBtn.isEnabled()) {
        await nextBtn.click();
        await page.waitForTimeout(150);
        const pageText = await page.locator('.hw-app').innerText();
        results.push([`${t.name}：分页结果仍无他人记录`, !otherMarkers.some(m => pageText.includes(m))]);
      }
    }

    await ctx.close();
  }

  console.log('--- 作业清单权限隔离验证结果 ---');
  let pass = true;
  for (const [name, ok] of results) {
    console.log((ok ? '  [OK]   ' : '  [FAIL] ') + name);
    if (!ok) pass = false;
  }
  if (allErrors.length) {
    console.log('页面错误:', allErrors.slice(0, 3));
    pass = false;
  }
  console.log(pass ? '全部通过' : '存在失败项');

  await browser.close();
  process.exit(pass ? 0 : 1);
})().catch(e => { console.error('执行异常:', e); process.exit(2); });
