'use strict';
/**
 * 教师喊话系统 · 许可证验签模块（模板）
 * 零第三方依赖，Node.js 18+。服务端接入时只需本文件 + 公钥，不需要私钥。
 *
 * 服务端接入示例：
 *   const { verifyLicense, collectMachineFingerprint } = require('./license-verify.cjs');
 *   const fs = require('node:fs');
 *   const PUBLIC_KEY = fs.readFileSync(path.join(__dirname, 'license-public.pem'), 'utf8');
 *   const result = verifyLicense(
 *     fs.readFileSync(path.join(__dirname, 'data', 'license.json'), 'utf8'),
 *     PUBLIC_KEY,
 *     { machineId: collectMachineFingerprint().code }
 *   );
 *   if (!result.ok) {
 *     console.error('[授权失败] ' + result.reason);
 *     process.exit(2);
 *   }
 */

const crypto = require('node:crypto');
const os = require('node:os');

const FORMAT = 1;
const CODE_PREFIX = 'TSL1';

/* ------------------------------------------------------------------ */
/* 编码与规范化                                                        */
/* ------------------------------------------------------------------ */

function canonicalize(value) {
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalize).join(',') + ']';
  }
  if (value !== null && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(function (k) {
      return JSON.stringify(k) + ':' + canonicalize(value[k]);
    }).join(',') + '}';
  }
  return JSON.stringify(value);
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64url');
}

function unb64url(str) {
  return Buffer.from(String(str), 'base64url');
}

function normalizeMachine(input) {
  return String(input || '').trim().toUpperCase().replace(/[^0-9A-F]/g, '');
}

function isMachineValid(machineHex) {
  return /^[0-9A-F]{32}$/.test(machineHex);
}

function formatMachine(hex32) {
  const s = String(hex32).toUpperCase();
  return [
    s.slice(0, 8), s.slice(8, 12), s.slice(12, 16),
    s.slice(16, 20), s.slice(20, 32),
  ].join('-');
}

/* ------------------------------------------------------------------ */
/* 机器指纹：取 CPU 型号 / 核数 / 内存 / 主机名 / 全部网卡 MAC / 平台    */
/* 结果稳定：网卡列表与键名均排序，避免枚举顺序变化导致误判。            */
/* ------------------------------------------------------------------ */

function collectMachineFingerprint() {
  const parts = [];
  const cpus = Array.isArray(os.cpus()) ? os.cpus() : [];
  parts.push('cpu:' + (cpus[0] && cpus[0].model ? cpus[0].model.trim().toLowerCase() : 'unknown'));
  parts.push('cores:' + cpus.length);
  parts.push('mem:' + Math.round(os.totalmem() / (1024 * 1024 * 1024)));
  parts.push('host:' + os.hostname().trim().toLowerCase());

  const macs = new Set();
  const ifaces = os.networkInterfaces() || {};
  for (const name of Object.keys(ifaces).sort()) {
    for (const ni of (ifaces[name] || [])) {
      const mac = String(ni.mac || '').trim().toLowerCase();
      if (!mac || /^(00:00:00:00:00:00|ff:ff:ff:ff:ff:ff)$/.test(mac)) continue;
      macs.add(mac);
    }
  }
  parts.push('mac:' + Array.from(macs).sort().join(','));
  parts.push('os:' + os.platform() + '/' + os.arch());

  const hex = crypto.createHash('sha256')
    .update(parts.join('|'), 'utf8')
    .digest('hex')
    .slice(0, 32);

  return { hex: hex.toUpperCase(), code: formatMachine(hex), source: parts };
}

/* ------------------------------------------------------------------ */
/* 解析与验签                                                          */
/* ------------------------------------------------------------------ */

function parseLicense(input) {
  if (typeof input === 'string') {
    const s = input.trim();
    if (s.indexOf(CODE_PREFIX + '.') === 0) {
      const parts = s.split('.');
      if (parts.length !== 3) throw new Error('授权码格式错误');
      return { alg: 'Ed25519', payload: parts[1], sig: parts[2] };
    }
    return JSON.parse(s);
  }
  return input;
}

/**
 * 校验许可证。
 * @param {string|object} input  license.json 内容、授权码字符串，或已解析对象
 * @param {string} publicKeyPem  Ed25519 公钥（PEM, SPKI）
 * @param {object} options       { machineId?: string, now?: Date }
 * @returns {{ok:boolean, reason?:string, payload?:object, daysLeft?:number}}
 */
function verifyLicense(input, publicKeyPem, options) {
  const opts = options || {};
  const now = opts.now instanceof Date ? opts.now : new Date();
  try {
    const lic = parseLicense(input);
    if (!lic || lic.alg !== 'Ed25519') {
      return { ok: false, reason: '不支持的签名算法' };
    }

    const publicKey = crypto.createPublicKey(publicKeyPem);
    const payloadBuf = unb64url(lic.payload);
    const sigBuf = unb64url(lic.sig);
    if (!crypto.verify(null, payloadBuf, publicKey, sigBuf)) {
      return { ok: false, reason: '签名校验失败（许可证被篡改，或非本系统签发）' };
    }

    const raw = payloadBuf.toString('utf8');
    let payload;
    try {
      payload = JSON.parse(raw);
    } catch (e) {
      return { ok: false, reason: '许可证内容无法解析' };
    }
    if (canonicalize(payload) !== raw) {
      return { ok: false, reason: '许可证内容格式非法' };
    }
    if (payload.v !== FORMAT) {
      return { ok: false, reason: '许可证版本不兼容', payload: payload };
    }

    if (opts.machineId !== undefined && opts.machineId !== null && opts.machineId !== '') {
      const expected = normalizeMachine(opts.machineId);
      const actual = normalizeMachine(payload.machineId);
      if (expected !== actual) {
        return {
          ok: false,
          reason: '许可证与本机不匹配（换机或复制他人许可证无效）',
          payload: payload,
        };
      }
    }

    let daysLeft = null;
    if (payload.expiresAt) {
      const expireMs = new Date(payload.expiresAt).getTime();
      if (!Number.isFinite(expireMs)) {
        return { ok: false, reason: '许可证有效期格式错误', payload: payload };
      }
      if (expireMs <= now.getTime()) {
        return { ok: false, reason: '许可证已过期，请联系授权方续期', payload: payload };
      }
      daysLeft = Math.ceil((expireMs - now.getTime()) / 86400000);
    }

    return { ok: true, payload: payload, daysLeft: daysLeft };
  } catch (e) {
    return { ok: false, reason: '许可证格式错误：' + e.message };
  }
}

module.exports = {
  FORMAT,
  CODE_PREFIX,
  canonicalize,
  b64url,
  unb64url,
  normalizeMachine,
  isMachineValid,
  formatMachine,
  collectMachineFingerprint,
  parseLicense,
  verifyLicense,
};
