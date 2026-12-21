'use strict';
/**
 * 客户端 · 音频帧处理（Q2 核心红线）
 *
 * 隐私不变量（INVARIANT）：
 *   1. 原始 PCM 样本只作为参数进入本模块，函数内仅计算数值指标；
 *   2. 计算结束即丢弃引用，本模块不持有、不缓存、不落盘任何样本；
 *   3. 对外只返回 { rms, dbfs, frameMs } 三个数字，无任何样本痕迹；
 *   4. 不提供任何读取/导出样本的 API —— 想违反红线在接口层就做不到。
 *
 * 对应配置 core.collect_raw_audio=false / persist_raw_audio=false / transmit_raw_audio=false。
 * 帧在内存的最长驻留由调用方按 core.audio_memory_max_ms 控制（默认 250ms 窗口）。
 */

/** 计算单帧 RMS 与 dBFS。samples 为 Float32Array（-1 ~ 1）。 */
function analyzeFrame(samples, sampleRate) {
  if (!samples || samples.length === 0) {
    return { rms: 0, dbfs: -Infinity, frameMs: 0, silent: true };
  }
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  const dbfs = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
  const frameMs = sampleRate > 0 ? (samples.length / sampleRate) * 1000 : 0;
  // 样本引用在此函数返回后即不可达 —— 即算即弃。
  return {
    rms: round(rms, 6),
    dbfs: isFinite(dbfs) ? round(dbfs, 2) : -Infinity,
    frameMs: round(frameMs, 3),
    silent: rms < 0.0001,
  };
}

/**
 * 滑窗聚合器：在内存维护固定时长的指标队列（不是音频队列）。
 * 注意：队列存的也是"每帧的 dbfs 数值"，不是样本本身；
 * 且长度上限由 maxMs 约束，超时自动出队。
 */
function createWindow(maxMs) {
  const capMs = maxMs > 0 ? maxMs : 250;
  let frames = [];   // { dbfs, t, frameMs } —— 指标，非音频
  let totalMs = 0;

  function push(metric, nowMs) {
    const m = typeof nowMs === 'number' ? nowMs : Date.now();
    frames.push({ dbfs: metric.dbfs, t: m, frameMs: metric.frameMs });
    totalMs += metric.frameMs || 0;
    // 容量裁剪：按累计时长，而非条数
    while (totalMs > capMs && frames.length > 1) {
      const old = frames.shift();
      totalMs -= old.frameMs || 0;
    }
  }

  function snapshot() {
    const valid = frames.filter(f => isFinite(f.dbfs));
    if (!valid.length) return { peak: -Infinity, avg: -Infinity, count: 0, windowMs: totalMs };
    const peak = Math.max.apply(null, valid.map(f => f.dbfs));
    const sum = valid.reduce((a, f) => a + f.dbfs, 0);
    return {
      peak: round(peak, 2),
      avg: round(sum / valid.length, 2),
      count: valid.length,
      windowMs: round(totalMs, 1),
    };
  }

  function clear() { frames = []; totalMs = 0; }
  function size() { return frames.length; }

  return { push, snapshot, clear, size };
}

function round(n, d) {
  const p = Math.pow(10, d);
  return Math.round(n * p) / p;
}

/** 暴露的 API —— 刻意不提供任何 getSamples/readPCM/export 方法 */
module.exports = { analyzeFrame, createWindow, __INVARIANT__: 'no raw sample leaves this module' };
