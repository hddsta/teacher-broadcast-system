'use strict';
/**
 * 客户端 · 隐私门面（Electron 主进程接入点）
 *
 * 把四个模块串成一条受控链路：
 *   授权门禁 → 音频帧即算即弃 → 指标滑窗 → 达标事件白名单构造 → 在线发送/离线缓冲
 *
 * 接入方式见 integration/PATCH-GUIDE.md（main.js 改法）。
 * 本文件零依赖，可在 Node 中直接测试。
 */

const gate = require('./consent-gate.cjs');
const audio = require('./audio-frame.cjs');
const builder = require('./report-builder.cjs');
const bufferMod = require('./offline-buffer.cjs');

/**
 * @param {object} fullCfg privacy-config.json 全量配置
 * @param {object} deps  { send(batch)->Promise, now()->number, onState?(s)->void }
 */
function createPrivacyClient(fullCfg, deps) {
  fullCfg = fullCfg || {};
  deps = deps || {};
  const send = typeof deps.send === 'function' ? deps.send : async () => { throw new Error('未配置 send'); };
  const now = typeof deps.now === 'function' ? deps.now : () => Date.now();

  let consentState = 'unconfigured';
  let deviceState = { available: true, permission: 'prompt' };
  const window = audio.createWindow(fullCfg.core && fullCfg.core.audio_memory_max_ms);
  const offline = bufferMod.createBuffer(fullCfg.offline_buffer);
  const reportCfg = fullCfg.report || {};

  function emitState() { if (typeof deps.onState === 'function') deps.onState(snapshot()); }

  /** 设置授权状态（告示确认 / 个人同意 / 撤回） */
  function setConsent(next) {
    const allowed = ['unconfigured', 'notice_pending', 'acknowledged', 'opted_in', 'revoked'];
    if (allowed.indexOf(next) === -1) throw new Error('非法授权状态：' + next);
    consentState = next;
    // 撤回同意：立即清空内存滑窗与离线缓冲，停止采集资格
    if (next === 'revoked') { window.clear(); offline.clear(); }
    emitState();
    return snapshot();
  }

  function setDevice(next) { deviceState = Object.assign({}, deviceState, next || {}); emitState(); return snapshot(); }

  /** 采集前必须调用；未过门禁返回 false，调用方不得读取麦克风 */
  function canStart() {
    const d = gate.canCollect(fullCfg.consent, consentState, deviceState);
    return d;
  }

  /**
   * 喂入一帧 PCM（Float32Array），内部即算即弃，只把指标压入滑窗。
   * 返回本帧指标；未过门禁时拒绝处理（返回 null）。
   */
  function feedFrame(samples, sampleRate) {
    if (!canStart().allowed) return null;
    const m = audio.analyzeFrame(samples, sampleRate);
    window.push(m, now());
    return m;
  }

  /** 当前滑窗指标快照（峰值/均值/时长），供状态机判定使用 */
  function metrics() { return window.snapshot(); }

  /**
   * 达标时产出一个合规上报事件；先构造成指标，再决定发/缓存。
   * raw 里若混入音频字段会被 buildEvent 拒绝（抛错）。
   */
  async function emitEvent(raw) {
    if (!canStart().allowed) throw new Error('未过授权门禁，拒绝产生上报事件');
    const payload = builder.buildEvent(raw, reportCfg); // 白名单构造，越界即抛错
    return dispatchOne(payload);
  }

  async function dispatchOne(payload) {
    try {
      await send([payload]);
      return { delivered: true, buffered: false };
    } catch (e) {
      offline.enqueue(payload);
      return { delivered: false, buffered: true, error: String(e && e.message || e) };
    }
  }

  /** 重连后补传离线指标；逐批发送，失败的重置缓冲 */
  async function flushOffline() {
    if (!offline.shouldFlushOnReconnect()) return { flushed: 0, failed: 0 };
    const batch = offline.drain();
    if (!batch.length) return { flushed: 0, failed: 0 };
    try {
      await send(batch);
      return { flushed: batch.length, failed: 0 };
    } catch (e) {
      // 发送失败：重新入队（仍只是指标），等待下次
      batch.forEach(p => offline.enqueue(p));
      return { flushed: 0, failed: batch.length, error: String(e && e.message || e) };
    }
  }

  function snapshot() {
    return {
      consentState,
      deviceState: Object.assign({}, deviceState),
      gate: gate.describe(fullCfg.consent, consentState, deviceState),
      offlineCount: offline.size(),
      metrics: window.snapshot(),
    };
  }

  return {
    setConsent, setDevice, canStart, feedFrame, metrics,
    emitEvent, flushOffline, snapshot,
    // 仅测试/排障用：明确标注，不返回任何音频
    __debug: { windowSize: window.size, offlineSize: offline.size },
  };
}

module.exports = { createPrivacyClient };
