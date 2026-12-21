'use strict';
/**
 * 授权执行守卫（方案：30 天宽限期 + 到期自动转轻阻断）
 *
 * - 有效授权（valid / expiring）：全部放行，且清除宽限期记录。
 * - 无有效授权（missing / invalid / expired / machine_mismatch）：
 *     首次检测到时记录起始时间到 server/data/license-grace.json，给 30 天宽限期；
 *     宽限期内仅提示、不阻断，所有功能可用。
 * - 宽限期结束：自动进入轻阻断，只拒绝「新增内容」类写操作，
 *     读取、登录、后台管理、静态资源、授权状态接口一律放行。
 *
 * 记录落盘，重启服务端不会重置宽限期；重新签发有效授权后记录自动清除。
 * 本模块不依赖服务端其它模块，可独立单元测试。
 */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_GRACE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const WRITE_METHODS = ['POST', 'PATCH', 'PUT', 'DELETE'];
// 「新增内容」类：发消息/公告、发文件、布置作业、读书事件上报
const CONTENT_TABLES = ['messages', 'announcements', 'file_transfers', 'homework', 'reading_events'];

function createLicenseGuard(opts) {
  const o = opts || {};
  const statusFn = o.statusFn;
  if (typeof statusFn !== 'function') throw new Error('statusFn 必须是返回授权状态对象的函数');
  const dataDir = o.dataDir || __dirname;
  const graceFile = o.graceFile || path.join(dataDir, 'license-grace.json');
  const graceDays = o.graceDays === undefined ? DEFAULT_GRACE_DAYS : Number(o.graceDays);
  const now = o.now || (() => Date.now());
  const cacheMs = o.cacheMs === undefined ? 15000 : Number(o.cacheMs);
  const log = o.log || (() => {});
  let cache = { at: -Infinity, value: null };

  function readGrace() {
    try {
      const g = JSON.parse(fs.readFileSync(graceFile, 'utf8'));
      if (g && typeof g.since === 'string' && isFinite(Date.parse(g.since))) return g;
    } catch (_) { /* 不存在或损坏则视为无记录 */ }
    return null;
  }
  function writeGrace(g) {
    try { fs.writeFileSync(graceFile, JSON.stringify(g, null, 2) + '\n', 'utf8'); }
    catch (e) { log('[授权] 宽限期记录写入失败：' + e.message); }
  }
  function removeGrace() {
    try { if (fs.existsSync(graceFile)) fs.unlinkSync(graceFile); } catch (_) {}
  }

  /** 当前执行档位：ok（有效） / grace（宽限期） / blocked（轻阻断已生效） */
  function enforcement() {
    const t = now();
    if (cache.value && t - cache.at < cacheMs) return cache.value;
    let st;
    try { st = statusFn() || {}; } catch (e) { st = { state: 'invalid', reason: '授权状态读取失败：' + e.message }; }
    const valid = st.state === 'valid' || st.state === 'expiring';
    let e;
    if (valid) {
      if (readGrace()) { removeGrace(); log('[授权] 检测到有效授权，已清除宽限期记录'); }
      e = { mode: 'ok', valid: true, state: st.state, graceDays,
        graceDaysLeft: null, graceSince: null, blockWrites: false, reason: st.reason || '' };
    } else {
      let g = readGrace();
      if (!g) {
        g = { since: new Date(t).toISOString(), state: st.state, reason: st.reason || '',
          note: '首次检测到无有效授权，开始 30 天宽限期；到期后仅限制新增内容类写操作' };
        writeGrace(g);
        log('[授权] 无有效授权（' + st.state + '），宽限期自 ' + g.since + ' 起算 ' + graceDays + ' 天');
      } else if (g.state !== st.state || g.reason !== (st.reason || '')) {
        g.state = st.state; g.reason = st.reason || ''; g.updatedAt = new Date(t).toISOString();
        writeGrace(g);
      }
      const elapsed = Math.max(0, t - Date.parse(g.since));
      const ended = elapsed >= graceDays * DAY_MS;
      e = {
        mode: ended ? 'blocked' : 'grace', valid: false, state: st.state, graceDays,
        graceDaysLeft: ended ? 0 : Math.ceil((graceDays * DAY_MS - elapsed) / DAY_MS),
        graceSince: g.since, blockWrites: ended, reason: st.reason || '',
      };
      if (ended && (!cache.value || cache.value.mode !== 'blocked')) {
        log('[授权] 宽限期已结束，自动转入轻阻断：仅拒绝新增内容类写操作');
      }
    }
    cache = { at: t, value: e };
    return e;
  }

  /** 是否为「新增内容」类写请求（轻阻断作用域） */
  function isContentWrite(req, url) {
    const m = String((req && req.method) || '').toUpperCase();
    if (WRITE_METHODS.indexOf(m) === -1) return false;
    const p = String((url && url.pathname) || '');
    if (p.indexOf('/rest/v1/') === 0) {
      const table = p.replace(/^\/rest\/v1\/?/, '').split('/')[0];
      return CONTENT_TABLES.indexOf(table) !== -1;
    }
    if (p.indexOf('/storage/v1/object/') === 0) return true; // 发送文件附件
    if (p.indexOf('/functions/v1/process-scheduled-') === 0) return true; // 定时消息/作业发布
    return false;
  }

  /**
   * 守卫检查。返回 { ok, enforcement, status?, body? }；
   * ok=false 时由调用方按 status/body 直接响应。
   */
  function check(req, url) {
    const e = enforcement();
    if (e.blockWrites && isContentWrite(req, url)) {
      return {
        ok: false, enforcement: e, status: 403,
        body: {
          message: '授权宽限期已结束，暂不能发送/布置新内容；历史数据仍可查看。请联系授权方签发 license.json 放到 server/data/ 目录并重启服务端。',
          code: 'LICENSE_BLOCKED', state: e.state,
          graceDays: e.graceDays, graceSince: e.graceSince, mode: e.mode,
        },
      };
    }
    return { ok: true, enforcement: e };
  }

  return { enforcement, check, isContentWrite, CONTENT_TABLES, DEFAULT_GRACE_DAYS };
}

module.exports = { createLicenseGuard, DEFAULT_GRACE_DAYS, CONTENT_TABLES };
