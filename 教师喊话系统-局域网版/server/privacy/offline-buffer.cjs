'use strict';
/**
 * 客户端 · 离线缓冲（Q2 / A4 断网补传）
 *
 * 只缓存 buildEvent() 产出的合规指标对象，绝不缓存音频。
 * 双上限：条数上限 max_items + 时长上限 max_age_hours，
 * 任一越界即淘汰最旧项，避免本地无限增长（也是隐私最小化）。
 */

function createBuffer(cfg) {
  cfg = cfg || {};
  const maxItems = Math.max(1, Number(cfg.max_items) || 500);
  const maxAgeMs = (Number(cfg.max_age_hours) || 72) * 3600 * 1000;
  const flushOnReconnect = cfg.flush_on_reconnect !== false;

  let items = []; // { payload, buffered_at }

  function enqueue(payload) {
    const now = Date.now();
    items.push({ payload: Object.freeze(Object.assign({}, payload)), buffered_at: now });
    evict(now);
    return items.length;
  }

  /** 淘汰过期与超额项，返回被淘汰数量 */
  function evict(now) {
    now = now || Date.now();
    const before = items.length;
    // 先按过期淘汰
    items = items.filter(it => (now - it.buffered_at) <= maxAgeMs);
    // 再按条数淘汰最旧（保序，items 天然按入队时间排序）
    if (items.length > maxItems) items = items.slice(items.length - maxItems);
    return before - items.length;
  }

  /** 取出全部待发指标并清空（供重连补传） */
  function drain() {
    evict();
    const out = items.map(it => it.payload);
    items = [];
    return out;
  }

  function peek() { evict(); return items.map(it => it.payload); }
  function size() { evict(); return items.length; }
  function clear() { items = []; }
  function shouldFlushOnReconnect() { return flushOnReconnect; }

  return { enqueue, evict, drain, peek, size, clear, shouldFlushOnReconnect };
}

module.exports = { createBuffer };
