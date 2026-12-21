'use strict';
/**
 * 服务端 · 隐私门面（Electron/Node 服务端接入点）
 *
 * 汇总所有服务端隐私能力，供 server.cjs 直接 require 使用。
 * 零依赖。
 */

const mw = require('./privacy-middleware.cjs');
const scope = require('./scope-filter.cjs');
const retention = require('./retention.cjs');
const api = require('./privacy-api.cjs');

/**
 * @param {object} fullCfg  privacy-config.json 全量
 * @param {object} db       服务端内存库（含三张 reading_* 表 + classrooms）
 * @param {object} opts     { auditSink, scheduleSave, getPrincipal(req) }
 */
function createPrivacyServer(fullCfg, db, opts) {
  fullCfg = fullCfg || {};
  db = db || {};
  opts = opts || {};
  const auditSink = opts.auditSink || (Array.isArray(db.privacy_audit) ? { records: db.privacy_audit } : []);
  let lastPurge = 0;

  /** 写入前校验：返回 mw.validateWrite 结果 */
  function guardWrite(table, body) {
    return mw.validateWrite(table, body, fullCfg.report);
  }

  /** 读取后脱敏：只返回白名单列 */
  function guardRead(table, rows) {
    return mw.sanitizeRead(table, rows, fullCfg.report);
  }

  /** 主体可见范围过滤 */
  function filterFor(principal, rows, table) {
    const scoped = scope.filterRows(rows, principal, db.classrooms || [], fullCfg.access);
    return table ? guardRead(table, scoped) : scoped;
  }

  /** 定时清理（由 server.cjs 定时器按间隔调用） */
  function maybePurge(nowMs) {
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    if (!retention.isDue(lastPurge, fullCfg.retention, now)) {
      return { ran: false, deleted_events: 0, deleted_daily: 0 };
    }
    lastPurge = now;
    const result = retention.purge(db, fullCfg.retention, now);
    result.ran = true;
    if (typeof opts.scheduleSave === 'function') opts.scheduleSave();
    api.writeAudit(auditSink, { id: 'system', role: 'admin', school_id: 'system' }, 'purge',
      'events#' + result.deleted_events + ',daily#' + result.deleted_daily, fullCfg);
    return result;
  }

  /** 接口分发：server.cjs 里对 /api/privacy/* 调用本函数 */
  function handleApi(pathname, method, req, resHelpers) {
    const principal = typeof opts.getPrincipal === 'function' ? opts.getPrincipal(req) : null;
    if (pathname === '/api/privacy/status' && method === 'GET') {
      return { status: 200, body: api.getStatus(fullCfg) };
    }
    if (pathname === '/api/privacy/export' && method === 'GET') {
      return api.exportData(db, principal, req.query || {}, fullCfg, auditSink);
    }
    if (pathname === '/api/privacy/delete' && method === 'POST') {
      return api.deleteData(db, principal, req.body || {}, fullCfg, auditSink);
    }
    return { status: 404, body: { message: '未知隐私接口' } };
  }

  return {
    guardWrite, guardRead, filterFor, maybePurge, handleApi,
    getStatus: () => api.getStatus(fullCfg),
    modules: { mw, scope, retention, api },
  };
}

module.exports = { createPrivacyServer };
