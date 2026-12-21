'use strict';
// 单元测试：授权宽限期 + 到期自动转轻阻断（不触碰真实服务端数据）
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createLicenseGuard, CONTENT_TABLES } = require('../教师喊话系统-局域网版/server/license-guard.cjs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-license-'));
const graceFile = path.join(tmp, 'license-grace.json');
let T = Date.parse('2026-12-17T00:00:00Z');
let state = { state: 'valid', reason: '授权有效' };
const g = createLicenseGuard({
  statusFn: () => state, graceFile, graceDays: 30, now: () => T, cacheMs: 0,
  log: () => {},
});
const req = (method, pathname) => ({ method, url: { pathname } });
let pass = 0;
function t(name, fn) { fn(); pass++; console.log('  [PASS] ' + name); }

try {
  t('有效授权：mode=ok，不落宽限期记录，内容写放行', () => {
    assert.strictEqual(g.enforcement().mode, 'ok');
    assert.ok(!fs.existsSync(graceFile));
    assert.deepStrictEqual(g.check(req('POST', '/rest/v1/messages'), { pathname: '/rest/v1/messages' }),
      { ok: true, enforcement: g.enforcement() });
  });

  t('识别新增内容类写操作（5 张表 + 上传 + 定时发布）', () => {
    CONTENT_TABLES.forEach(tb => assert.ok(g.isContentWrite({ method: 'POST' }, { pathname: '/rest/v1/' + tb }), tb));
    assert.ok(g.isContentWrite({ method: 'PATCH' }, { pathname: '/rest/v1/messages' }));
    assert.ok(g.isContentWrite({ method: 'DELETE' }, { pathname: '/rest/v1/homework' }));
    assert.ok(g.isContentWrite({ method: 'POST' }, { pathname: '/storage/v1/object/files/x.pdf' }));
    assert.ok(g.isContentWrite({ method: 'POST' }, { pathname: '/functions/v1/process-scheduled-messages' }));
    assert.ok(!g.isContentWrite({ method: 'GET' }, { pathname: '/rest/v1/messages' }));
    assert.ok(!g.isContentWrite({ method: 'POST' }, { pathname: '/rest/v1/users' }), '登录/用户管理不拦');
    assert.ok(!g.isContentWrite({ method: 'POST' }, { pathname: '/rest/v1/operation_logs' }), '日志不拦');
    assert.ok(!g.isContentWrite({ method: 'POST' }, { pathname: '/rest/v1/reading_rules' }), '规则维护不拦');
    assert.ok(!g.isContentWrite({ method: 'POST' }, { pathname: '/api/license/status' }), '授权状态不拦');
  });

  state = { state: 'missing', reason: '未在 server/data/license.json 找到授权文件' };
  t('首次无授权：创建宽限期记录，mode=grace，剩余 30 天，写操作全部放行', () => {
    const e = g.enforcement();
    assert.strictEqual(e.mode, 'grace');
    assert.strictEqual(e.graceDaysLeft, 30);
    assert.ok(fs.existsSync(graceFile));
    const r = g.check(req('POST', '/rest/v1/messages'), { pathname: '/rest/v1/messages' });
    assert.strictEqual(r.ok, true);
  });

  T += 29 * 24 * 3600 * 1000;
  t('第 29 天：仍为 grace（剩余 1 天），内容写放行', () => {
    const e = g.enforcement();
    assert.strictEqual(e.mode, 'grace');
    assert.strictEqual(e.graceDaysLeft, 1);
    assert.strictEqual(g.check(req('POST', '/rest/v1/homework'), { pathname: '/rest/v1/homework' }).ok, true);
  });

  T += 2 * 24 * 3600 * 1000;
  t('第 31 天：自动转 blocked，内容写 403 LICENSE_BLOCKED', () => {
    const e = g.enforcement();
    assert.strictEqual(e.mode, 'blocked');
    assert.strictEqual(e.graceDaysLeft, 0);
    assert.strictEqual(e.blockWrites, true);
    const r = g.check(req('POST', '/rest/v1/messages'), { pathname: '/rest/v1/messages' });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.status, 403);
    assert.strictEqual(r.body.code, 'LICENSE_BLOCKED');
  });

  t('轻阻断只拦新增内容：读取/登录/后台管理/授权状态/静态资源均放行', () => {
    const paths = [
      ['GET', '/rest/v1/messages'], ['GET', '/api/license/status'], ['GET', '/health'],
      ['GET', '/assets/index-BodEkIJJ.js'], ['GET', '/config.js'],
      ['PATCH', '/rest/v1/users'], ['POST', '/rest/v1/operation_logs'],
      ['POST', '/rest/v1/reading_rules'], ['POST', '/storage/v1/object/../../etc'],
    ];
    paths.forEach(([m, p]) => {
      if (p.indexOf('/storage/v1/object/') === 0) return; // 上传属于内容写，单独断言
      assert.strictEqual(g.check(req(m, p), { pathname: p }).ok, true, m + ' ' + p);
    });
    assert.strictEqual(g.check(req('POST', '/storage/v1/object/files/x.pdf'), { pathname: '/storage/v1/object/files/x.pdf' }).ok, false);
    assert.strictEqual(g.check(req('POST', '/functions/v1/process-scheduled-homework'), { pathname: '/functions/v1/process-scheduled-homework' }).ok, false);
  });

  t('重新签发有效授权：立即恢复 ok，宽限期记录被清除', () => {
    state = { state: 'valid', reason: '授权有效' };
    assert.strictEqual(g.enforcement().mode, 'ok');
    assert.ok(!fs.existsSync(graceFile));
    assert.strictEqual(g.check(req('POST', '/rest/v1/messages'), { pathname: '/rest/v1/messages' }).ok, true);
  });

  t('再次失去授权：重新起算 30 天宽限期（不沿用旧 since）', () => {
    state = { state: 'machine_mismatch', reason: '绑定另一台服务器' };
    const e = g.enforcement();
    assert.strictEqual(e.mode, 'grace');
    assert.strictEqual(e.graceDaysLeft, 30);
    assert.strictEqual(e.graceSince, new Date(T).toISOString());
  });

  t('宽限期记录跨实例持久（模拟重启服务端）', () => {
    const g2 = createLicenseGuard({ statusFn: () => state, graceFile, graceDays: 30, now: () => T, cacheMs: 0, log: () => {} });
    T += 31 * 24 * 3600 * 1000;
    assert.strictEqual(g2.enforcement().mode, 'blocked');
  });

  console.log('\n[CHECK] ' + pass + ' 项全部通过');
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
}
