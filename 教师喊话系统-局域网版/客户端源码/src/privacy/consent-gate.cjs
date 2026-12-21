'use strict';
/**
 * 客户端 · 授权门禁（Q2 / P1）
 * 决策"当前是否允许开启声采集"。纯函数，无副作用，便于测试。
 *
 * 门禁是隐私第一道闸：任何路径要 start() 采集，必须先过 canCollect()。
 * 场所告知模式（venue_notice）：必须展现告示并确认后才允许采集；
 * 逐人同意模式（opt_in，需 P1 确认）：必须取得个人同意才允许。
 */

/** 决策原因的中文说明，供 UI 直接展示 */
const REASON_TEXT = {
  ok: '允许采集',
  notice_required: '需先阅读并确认采集告知',
  consent_required: '需先取得个人同意',
  consent_revoked: '同意已撤回，采集已停止',
  device_unavailable: '麦克风不可用',
  device_denied: '麦克风权限被拒绝',
};

/**
 * 是否可以开启采集
 * @param {object} cfg        privacy-config.json 中的 consent 段
 * @param {string} consentState  ConsentState
 * @param {object} deviceState   DeviceState
 * @returns {{allowed:boolean, reason:string}}
 */
function canCollect(cfg, consentState, deviceState) {
  cfg = cfg || {};
  deviceState = deviceState || { available: true, permission: 'granted' };

  // 开关关闭：直接拒绝（物理上不采）
  if (cfg.enabled === false) {
    return decide(false, 'consent_required');
  }

  // 设备层：不可用 / 权限拒绝，优先拦截
  if (deviceState.permission === 'denied') return decide(false, 'device_denied');
  if (deviceState.available === false || deviceState.permission === 'unsupported') {
    return decide(false, 'device_unavailable');
  }

  // 同意撤回：最高优先级阻断，任何模式都停
  if (consentState === 'revoked') return decide(false, 'consent_revoked');

  const mode = cfg.mode || 'venue_notice';

  if (mode === 'opt_in') {
    // 逐人同意模式：必须 opted_in
    if (cfg.require_personal_consent !== false && consentState !== 'opted_in') {
      return decide(false, 'consent_required');
    }
    return decide(true, 'ok');
  }

  // 默认 venue_notice：必须已确认告示
  if (consentState !== 'acknowledged' && consentState !== 'opted_in') {
    return decide(false, 'notice_required');
  }
  return decide(true, 'ok');
}

function decide(allowed, reason) {
  return { allowed, reason, text: REASON_TEXT[reason] || reason };
}

/**
 * 一次性读取门禁快照（供看板/状态栏显示）
 */
function describe(cfg, consentState, deviceState) {
  const d = canCollect(cfg, consentState, deviceState);
  return {
    collecting_allowed: d.allowed,
    reason: d.reason,
    reason_text: d.text,
    mode: (cfg && cfg.mode) || 'venue_notice',
  };
}

module.exports = { canCollect, describe, REASON_TEXT };
