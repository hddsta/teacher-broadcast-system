'use strict';
/**
 * 客户端 · 上报构造器（Q2 第二道闸）
 *
 * 任何要发往服务端的达标事件，必须经 buildEvent() 构造。
 * 它只从白名单取字段，并对值做类型/长度/范围校验；
 * 白名单外字段（含一切 audio/pcm/sample/base64/blob 等敏感字段名）不会进入输出对象。
 * 这样即便上层误传了音频，也不会离开客户端。
 */

const ALLOWED_TYPES = {
  classroom_id: 'string', grade: 'string', school_id: 'string',
  triggered_at: 'string', peak_db: 'number', avg_db: 'number',
  hold_seconds: 'number', session_key: 'string', client_version: 'string',
};
const REQUIRED = ['classroom_id', 'grade', 'school_id', 'triggered_at', 'peak_db', 'avg_db', 'hold_seconds', 'session_key'];

/**
 * 构造合规上报负载；抛错表示输入非法，调用方应丢弃而非上报。
 * @param {object} raw 原始事件（可能含任意多余字段）
 * @param {object} reportCfg privacy-config 的 report 段
 */
function buildEvent(raw, reportCfg) {
  raw = raw || {};
  reportCfg = reportCfg || {};
  const allowed = reportCfg.allowed_fields || Object.keys(ALLOWED_TYPES);
  const maxLen = reportCfg.max_string_length || 80;
  const maxAbs = reportCfg.max_number_abs || 100000;
  const forbidden = reportCfg.forbidden_field_patterns || [];

  // 拦截：若原始对象出现禁用字段名，直接拒绝整条（防御性，表明上游已越界）
  const badKeys = Object.keys(raw).filter(k => isForbiddenKey(k, forbidden));
  if (badKeys.length) {
    throw new Error('上报负载含违禁字段：' + badKeys.join(','));
  }

  const out = {};
  for (const key of allowed) {
    if (!(key in raw) || raw[key] === undefined || raw[key] === null) continue;
    const val = raw[key];
    const expect = ALLOWED_TYPES[key];
    if (expect === 'string') {
      const s = String(val);
      if (s.length > maxLen) throw new Error('字段过长：' + key);
      // ISO 时间字段做基本格式校验
      if (key === 'triggered_at' && isNaN(Date.parse(s))) throw new Error('时间格式非法：triggered_at');
      out[key] = s;
    } else if (expect === 'number') {
      const n = Number(val);
      if (!isFinite(n) || Math.abs(n) > maxAbs) throw new Error('数值非法：' + key);
      out[key] = n;
    }
  }

  const missing = REQUIRED.filter(k => !(k in out));
  if (missing.length) throw new Error('缺少必填字段：' + missing.join(','));

  // 输出对象在构造时即固定键集合，绝不携带 raw 的引用
  return Object.freeze(out);
}

/** 字段名是否命中违禁模式（大小写不敏感、子串匹配） */
function isForbiddenKey(key, patterns) {
  const lower = String(key).toLowerCase();
  return patterns.some(p => lower.indexOf(String(p).toLowerCase()) !== -1);
}

/** 批量构造：逐条 sanitize，单条失败不影响整批（坏条被丢弃并记录） */
function buildBatch(items, reportCfg) {
  reportCfg = reportCfg || {};
  const maxItems = reportCfg.max_items_per_batch || 200;
  const accepted = [];
  const rejected = [];
  const list = Array.isArray(items) ? items : [];
  for (const it of list) {
    if (accepted.length >= maxItems) { rejected.push({ item: it, why: 'batch_full' }); continue; }
    try {
      accepted.push(buildEvent(it, reportCfg));
    } catch (e) {
      rejected.push({ item: it, why: e.message });
    }
  }
  return { accepted, rejected };
}

module.exports = { buildEvent, buildBatch, isForbiddenKey, REQUIRED };
