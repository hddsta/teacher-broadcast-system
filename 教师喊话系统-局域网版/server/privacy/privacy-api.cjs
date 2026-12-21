'use strict';
/**
 * 服务端 · 隐私接口层（Q2 / P4 数据主体权利）
 *
 * 提供三个接口处理器，供 server.cjs 挂载：
 *   GET  /api/privacy/status   -> 隐私配置就绪状态（前端角标/告示用）
 *   GET  /api/privacy/export   -> 按主体范围导出指标（鉴权+审计）
 *   POST /api/privacy/delete   -> 按主体范围删除指标（鉴权+审计+二次确认口令）
 *
 * 安全不变量：
 *   - principal 必须由鉴权层注入，不得从 query/body 读取"自称角色"；
 *   - 导出/删除都经过 scope-filter 收口；
 *   - 删除必须带 confirm==='DELETE' 二次确认；
 *   - 所有操作写 privacy_audit 审计日志。
 */

const scope = require('./scope-filter.cjs');

const PRIVACY_TABLES = ['reading_events', 'reading_daily'];

/** 隐私就绪状态（可公开，供前端展示"数据最小化已启用"） */
function getStatus(fullCfg) {
  fullCfg = fullCfg || {};
  const core = fullCfg.core || {};
  const consent = fullCfg.consent || {};
  const notice = String(consent.notice_text || '').trim();
  return {
    version: fullCfg.version || '1.0.0',
    minimize_enabled: core.collect_raw_audio === false && core.persist_raw_audio === false && core.transmit_raw_audio === false,
    raw_audio_handling: 'never_collected_never_stored_never_transmitted',
    report_whitelist: (fullCfg.report && fullCfg.report.allowed_fields) || [],
    consent_mode: consent.mode || 'venue_notice',
    notice_configured: notice.length > 0,
    notice_text: notice || '',
    notice_pending: notice.length === 0,           // P2 未填 → 未就绪
    subject_rights: {
      export: !!(fullCfg.subject_rights && fullCfg.subject_rights.export_enabled),
      delete: !!(fullCfg.subject_rights && fullCfg.subject_rights.delete_enabled),
    },
    retention_days: (fullCfg.retention && fullCfg.retention.event_days) || 365,
  };
}

/** 导出：返回主体范围内的合规指标（不含任何音频） */
function exportData(db, principal, query, fullCfg, auditSink) {
  const vp = scope.validatePrincipal(principal);
  if (!vp.ok) return { status: 403, body: { message: '鉴权失败：' + vp.reason } };
  if (!(fullCfg.subject_rights && fullCfg.subject_rights.export_enabled)) {
    return { status: 403, body: { message: '导出功能未启用' } };
  }
  query = query || {};
  const table = PRIVACY_TABLES.indexOf(query.table) !== -1 ? query.table : 'reading_events';
  const rows = (db[table] || []).slice();
  const filtered = scope.filterRows(rows, principal, db.classrooms || [], fullCfg.access);
  const safe = require('./privacy-middleware.cjs').sanitizeRead(table, filtered, fullCfg.report);
  writeAudit(auditSink, principal, 'export', table + '#' + safe.length, fullCfg);
  return { status: 200, body: { table, count: safe.length, rows: safe } };
}

/** 删除：主体范围内指标，二次确认口令 mandatory */
function deleteData(db, principal, body, fullCfg, auditSink) {
  const vp = scope.validatePrincipal(principal);
  if (!vp.ok) return { status: 403, body: { message: '鉴权失败：' + vp.reason } };
  if (!(fullCfg.subject_rights && fullCfg.subject_rights.delete_enabled)) {
    return { status: 403, body: { message: '删除功能未启用' } };
  }
  body = body || {};
  if (body.confirm !== 'DELETE') {
    return { status: 400, body: { message: '需二次确认：confirm 必须为 "DELETE"' } };
  }
  const table = PRIVACY_TABLES.indexOf(body.table) !== -1 ? body.table : 'reading_events';
  const all = db[table] || [];
  const visible = scope.visibleClassrooms(principal, db.classrooms || [], fullCfg.access);
  if (visible === null) {
    // 管理员：删除该表全部（按表清空）
    const n = all.length;
    db[table] = [];
    writeAudit(auditSink, principal, 'delete', table + '#' + n + '(all)', fullCfg);
    return { status: 200, body: { table, deleted: n } };
  }
  if (!visible || visible.size === 0) {
    return { status: 200, body: { table, deleted: 0, note: '无可见班级' } };
  }
  const before = all.length;
  db[table] = all.filter(r => !visible.has(r.classroom_id));
  const deleted = before - db[table].length;
  writeAudit(auditSink, principal, 'delete', table + '#' + deleted, fullCfg);
  return { status: 200, body: { table, deleted } };
}

/** 写审计（失败不影响主流程，但要打日志） */
function writeAudit(auditSink, principal, action, detail, fullCfg) {
  const rec = {
    id: 'pa_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
    actor_id: principal.id,
    role: principal.role,
    action,
    target_scope: detail,
    at: new Date().toISOString(),
  };
  try {
    if (typeof auditSink === 'function') auditSink(rec);
    else if (auditSink && Array.isArray(auditSink.records)) auditSink.records.push(rec);
    else if (Array.isArray(auditSink)) auditSink.push(rec);
  } catch (e) {
    console.error('[privacy] 审计写入失败：' + e.message);
  }
  return rec;
}

module.exports = { getStatus, exportData, deleteData, writeAudit, PRIVACY_TABLES };
