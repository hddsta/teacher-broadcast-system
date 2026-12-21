'use strict';
/**
 * 服务端 · 保留期清理（Q2 / P3 / 方案 04）
 *
 * 明细 reading_events 到 retention.event_days 天即物理删除（默认 365 天）；
 * 聚合 reading_daily 的 retention.daily_days=0 表示长期保留。
 * 纯函数式：直接操作传入的 db 对象（与 server.cjs 同一份内存库），
 * 由调用方在定时任务里按 clean_interval_minutes 触发，并在变更后 scheduleSave()。
 */

/**
 * 执行一次清理
 * @param {object} db          服务端内存库（含 db.reading_events / db.reading_daily）
 * @param {object} retentionCfg privacy-config 的 retention 段
 * @param {number} nowMs        当前时间（可注入以便测试）
 * @returns {{deleted_events:number, deleted_daily:number, cutoff:string}}
 */
function purge(db, retentionCfg, nowMs) {
  retentionCfg = retentionCfg || {};
  db = db || {};
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  const eventDays = Number(retentionCfg.event_days) || 365;
  const dailyDays = Number(retentionCfg.daily_days) || 0;
  const cutoffEvent = now - eventDays * 86400 * 1000;

  let deletedEvents = 0;
  let deletedDaily = 0;

  if (Array.isArray(db.reading_events)) {
    const before = db.reading_events.length;
    db.reading_events = db.reading_events.filter(r => {
      const t = Date.parse(r.triggered_at);
      return isNaN(t) ? true : t >= cutoffEvent; // 时间非法保守保留，避免误删
    });
    deletedEvents = before - db.reading_events.length;
  }

  if (dailyDays > 0 && Array.isArray(db.reading_daily)) {
    const cutoffDaily = now - dailyDays * 86400 * 1000;
    const before = db.reading_daily.length;
    db.reading_daily = db.reading_daily.filter(r => {
      const t = Date.parse(r.date);
      return isNaN(t) ? true : t >= cutoffDaily;
    });
    deletedDaily = before - db.reading_daily.length;
  }

  return {
    deleted_events: deletedEvents,
    deleted_daily: deletedDaily,
    event_cutoff: new Date(cutoffEvent).toISOString(),
    daily_days: dailyDays,
  };
}

/** 是否到了该清理的间隔（供定时器判断） */
function isDue(lastRunMs, retentionCfg, nowMs) {
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  if (retentionCfg.auto_clean_enabled === false) return false;
  const intervalMs = (Number(retentionCfg.clean_interval_minutes) || 1440) * 60 * 1000;
  return !lastRunMs || (now - lastRunMs) >= intervalMs;
}

module.exports = { purge, isDue };
