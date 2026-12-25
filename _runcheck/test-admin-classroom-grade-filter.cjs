'use strict';
// 验证：管理员后台教室管理页「按年级筛选」与搜索、分页、清除筛选联动
// 使用路由拦截注入只读模拟教室数据，不修改真实 db.json
const { chromium } = require('../app-bwew51emjuo1/node_modules/playwright');

const BASE = 'http://127.0.0.1:8099';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const adminUser = {
  id: 'u_admin_0001',
  username: 'admin',
  role: 'admin',
  displayName: '系统管理员',
  school: '',
  school_id: '',
  grade: '',
  grade_id: '',
  subject: '',
  notes: '',
  status: 'active',
  permissions: ['manage_all_classrooms', 'manage_classroom', 'view_stats', 'system_config'],
  createdAt: '2026-12-10T06:30:21.999Z',
  lastLoginAt: '2026-12-21T04:05:22.798Z',
};

// 模拟 25 间教室：高一A级 10、高二B级 8、初三(1)班 5、未设年级 2
const GRADES = [
  ['高一A级', 10],
  ['高二B级', 8],
  ['初三(1)班', 5],
  ['', 2],
];
const mockClassrooms = [];
let idx = 0;
for (const [grade, count] of GRADES) {
  for (let i = 1; i <= count; i++) {
    idx++;
    mockClassrooms.push({
      id: `mock_c_${idx}`,
      name: `${grade || '未分级'}教室${i}`,
      school: '示例中学',
      grade,
      device_token: `tk_${idx}_abcdefghijklmnop`,
      is_online: idx % 2 === 0,
      last_heartbeat: '2026-12-22T03:00:00.000Z',
      client_version: '1.0.0',
      created_by: 'u_admin_0001',
      group_ids: [],
      status: 'active',
      created_at: '2026-12-10T08:00:00.000Z',
    });
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  // 只读拦截教室表，返回模拟数据
  await page.route('**/rest/v1/classrooms*', async route => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockClassrooms) });
    } else {
      await route.continue();
    }
  });

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(u => sessionStorage.setItem('tts_current_user', JSON.stringify(u)), adminUser);
  await page.goto(BASE + '/admin/classrooms', { waitUntil: 'networkidle' });
  await page.waitForSelector('input[placeholder="搜索教室或学校..."]', { timeout: 15000 });
  await page.waitForTimeout(400);

  const results = [];
  const gradeTrigger = page.locator('button[role="combobox"]').filter({ hasText: '全部年级' });
  const searchInput = page.locator('input[placeholder="搜索教室或学校..."]');
  const rows = () => page.locator('tbody tr');
  const countText = () => page.locator('text=/筛选出 \\d+ 间/').first().textContent();

  async function chooseGrade(label) {
    await gradeTrigger.click();
    await page.getByRole('option', { name: label, exact: true }).click();
    await page.waitForTimeout(150);
  }

  // 1. 默认全部年级
  const defaultCount = (await countText()).trim();
  const defaultRows = await rows().count();
  const defaultTrigger = await gradeTrigger.count();
  results.push(['默认显示全部年级', defaultTrigger === 1 && defaultCount === '筛选出 25 间' && defaultRows === 20]);

  // 2. 选择高一A级后仅显示该年级
  await chooseGrade('高一A级');
  const g1Count = (await countText()).trim();
  const g1Rows = await rows().count();
  const g1Grades = await page.locator('tbody tr td:nth-child(3)').allTextContents();
  results.push(['按年级筛选仅展示该年级', g1Count === '筛选出 10 间' && g1Rows === 10 && g1Grades.every(g => g === '高一A级')]);

  // 3. 与搜索联动
  await searchInput.fill('教室3');
  const gsCount = (await countText()).trim();
  const gsRows = await rows().count();
  results.push(['年级筛选与搜索联动', gsCount === '筛选出 1 间' && gsRows === 1]);

  // 4. 清除筛选恢复
  await page.getByRole('button', { name: '清除筛选' }).click();
  await page.waitForTimeout(150);
  const clearedCount = (await countText()).trim();
  const clearedTrigger = await gradeTrigger.count();
  const clearedSearch = await searchInput.inputValue();
  results.push(['清除筛选恢复全部', clearedCount === '筛选出 25 间' && clearedTrigger === 1 && clearedSearch === '']);

  // 5. 未设年级
  await chooseGrade('未设年级');
  const noneCount = (await countText()).trim();
  const noneRows = await rows().count();
  results.push(['未设年级筛选可用', noneCount === '筛选出 2 间' && noneRows === 2]);

  // 6. 分页联动：先翻到第 2 页，再切年级应回到第 1 页
  await page.getByRole('button', { name: '清除筛选' }).click();
  await page.waitForTimeout(150);
  await page.getByRole('button', { name: '第 2 页' }).click();
  await page.waitForTimeout(150);
  const page2Rows = await rows().count();
  await chooseGrade('高二B级');
  const afterGradePage1 = await page.getByRole('button', { name: '第 1 页' }).getAttribute('aria-current');
  const g2Count = (await countText()).trim();
  results.push(['切年级自动回到第1页', page2Rows === 5 && afterGradePage1 === 'page' && g2Count === '筛选出 8 间']);

  // 7. 待审核标签页联动（模拟数据全为 active，选年级后应为 0）
  await page.getByRole('tab', { name: /待审核/ }).click();
  await page.waitForTimeout(150);
  const pendingCount = (await countText()).trim();
  results.push(['与待审核标签联动', pendingCount === '筛选出 0 间']);

  console.log('--- 年级筛选验证结果 ---');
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
