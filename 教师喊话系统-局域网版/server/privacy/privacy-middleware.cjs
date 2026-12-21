'use strict';
/**
 * 服务端 · 隐私中间件（Q2 第三道闸：落库前）
 *
 * 现有 server.cjs 的 REST 是通用透传：POST 任何字段都会原样写进 db.json。
 * 这是隐私风险——若客户端（或被攻陷的端点）POST 一个带 audio/base64 的字段，
 * 服务端会把它永久落盘。本中间件在写入前强制校验：
 *   - 表名必须是隐私相关的合规表；
 *   - 每个字段必须在白名单内；
 *   - 字段名不得命中违禁模式（audio/pcm/base64/blob/...）；
 *   - 值类型/长度/范围合法；
 *   - 批条数上限。
 * 校验失败返回 {ok:false, status, message}，调用方据此拒绝该请求。
 */

const FIELD_TYPES = {
  reading_events: {
    classroom_id: 'string', grade: 'string', school_id: 'string',
    triggered_at: 'string', peak_db: 'number', avg_db: 'number',
    hold_seconds: 'number', session_key: 'string', client_version: 'string',
  },
  reading_rules: {
    id: 'string', scope: 'string', grade: 'string', school_id: 'string',
    threshold_db: 'number', hold_seconds: 'number', window_seconds: 'number',
    frame_ratio: 'number', cooldown_seconds: 'number',
    max_rewards_per_session: 'number', active_windows: 'string', time_windows: 'string',
    enabled: 'boolean', updated_by: 'string', updated_at: 'string',
  },
  reading_daily: {
    id: 'string', classroom_id: 'string', grade: 'string', school_id: 'string',
    date: 'string', times: 'number', hold_minutes: 'number',
    peak_db: 'number', avg_db_weighted: 'number', updated_at: 'string',
  },
};
const REQUIRED_BY_TABLE = {
  reading_events: ['classroom_id', 'grade', 'school_id', 'triggered_at', 'peak_db', 'avg_db', 'hold_seconds', 'session_key'],
  reading_rules: ['scope', 'threshold_db', 'hold_seconds'],
  reading_daily: ['id', 'classroom_id', 'grade', 'school_id', 'date', 'times'],
};
/** 系统自动生成、允许存在但不接受客户端指定的字段 */
const SERVER_MANAGED = ['id', 'created_at'];
/** 读书时段是一周多时段的 JSON，单独放宽；其余字段仍受 report.max_string_length 限制 */
const FIELD_MAX_LENGTH = { time_windows: 4000 };

function validateWrite(table, body, reportCfg) {
  reportCfg = reportCfg || {};
  const types = FIELD_TYPES[table];
  if (!types) return fail(404, '非隐私合规表，拒绝写入：' + table);

  const items = Array.isArray(body) ? body : [body];
  const maxItems = reportCfg.max_items_per_batch || 200;
  if (items.length > maxItems) return fail(413, '批量条数超限（上限 ' + maxItems + '）');

  const forbidden = reportCfg.forbidden_field_patterns || [];
  const maxLen = reportCfg.max_string_length || 80;
  const maxAbs = reportCfg.max_number_abs || 100000;
  const cleaned = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return fail(400, '第 ' + i + ' 条不是对象');
    }
    for (const key of Object.keys(item)) {
      if (isForbidden(key, forbidden)) return fail(422, '违禁字段名：' + key);
      if (SERVER_MANAGED.indexOf(key) !== -1) continue; // 服务端字段交给上层生成，不校验
      if (!(key in types)) return fail(422, '白名单外字段：' + key);
    }
    // 必填：单校模式下客户端常未配置 readingSchoolId，
    // reading_events 的 school_id 允许为空串（由服务端按规则/学校补全），其余字段仍严格校验。
    const req = REQUIRED_BY_TABLE[table] || [];
    for (const k of req) {
      const allowEmpty = table === 'reading_events' && k === 'school_id';
      if (!allowEmpty && (!(k in item) || item[k] === undefined || item[k] === null || item[k] === '')) {
        return fail(422, '缺少必填字段：' + k);
      }
    }
    // 类型与范围
    const row = {};
    for (const k of Object.keys(item)) {
      const expect = types[k];
      if (!expect) { row[k] = item[k]; continue; }
      const v = item[k];
      if (expect === 'string') {
        const s = String(v);
        if (s.length > (FIELD_MAX_LENGTH[k] || maxLen)) return fail(422, '字段过长：' + k);
        row[k] = s;
      } else if (expect === 'number') {
        const n = Number(v);
        if (!isFinite(n) || Math.abs(n) > maxAbs) return fail(422, '数值非法：' + k);
        row[k] = n;
      } else if (expect === 'boolean') {
        if (typeof v !== 'boolean') return fail(422, '布尔字段类型错误：' + k);
        row[k] = v;
      }
    }
    cleaned.push(row);
  }
  return { ok: true, data: cleaned, isArray: Array.isArray(body) };
}

/** 读取过滤：只返回白名单列，杜绝 select=* 把隐藏字段带出去 */
function sanitizeRead(table, rows, reportCfg) {
  const types = FIELD_TYPES[table];
  if (!types) return rows;
  const allowed = Object.keys(types).concat(SERVER_MANAGED);
  return rows.map(r => {
    const out = {};
    for (const k of allowed) if (k in r) out[k] = r[k];
    return out;
  });
}

function isForbidden(key, patterns) {
  const lower = String(key).toLowerCase();
  return (patterns || []).some(p => lower.indexOf(String(p).toLowerCase()) !== -1);
}

function fail(status, message) { return { ok: false, status, message }; }

module.exports = { validateWrite, sanitizeRead, isForbidden, FIELD_TYPES };
