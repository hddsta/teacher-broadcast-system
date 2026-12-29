'use strict';
/**
 * Teacher Broadcast System (TBS) · 教师喊话系统 · 局域网服务端
 * 零第三方依赖：Node.js 18+ 内置模块即可运行。
 * 同时提供：静态网站 / Supabase 兼容 REST / Realtime WebSocket / Storage / 定时任务。
 */
process.title = 'Teacher Broadcast System - LAN Server';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const WEB_DIR = path.resolve(ROOT, '..', 'web');
const CONFIG_FILE = path.join(ROOT, 'config.json');
const LICENSE_FILE = path.join(DATA_DIR, 'license.json');
const LICENSE_PUBKEY_FILE = path.join(ROOT, 'license-public.pem');

// 授权验签：只读授权状态页使用。私钥不在服务端，无法伪造。
let licenseVerify = null;
try { licenseVerify = require('./license-verify.cjs'); } catch (_) { /* 缺少模块时降级为未授权 */ }
// 授权执行：30 天宽限期，到期自动转轻阻断（只拒绝新增内容类写操作）
// 容错：部署时若只更新了 server.cjs 而漏拷 license-guard.cjs，降级为「只提示不阻断」，保证服务能正常启动。
let guard;
try {
  const licenseGuard = require('./license-guard.cjs');
  guard = licenseGuard.createLicenseGuard({ statusFn: () => getLicenseStatus(), dataDir: DATA_DIR,
    log: m => console.log(m) });
} catch (e) {
  console.error('[授权] 未加载 license-guard.cjs，授权守卫已降级为不阻断（建议把 server/license-guard.cjs 一并拷到 server 目录）：' + e.message);
  guard = {
    check: () => ({ ok: true }),
    enforcement: () => ({ mode: 'disabled', valid: false, state: 'unknown', graceDays: 0,
      graceDaysLeft: null, graceSince: null, blockWrites: false,
      reason: '未安装 license-guard.cjs，授权守卫未启用' }),
  };
}

// ── 读书声集成（Q2 隐私合规）──────────────────────────────────────────
// 复用已交付的隐私模块；任一模块缺失时整体降级为"未启用"，不影响原有服务。
let privacy = null;
try {
  const pcfg = require('./privacy/privacy-config.json');
  privacy = {
    cfg: pcfg,
    middleware: require('./privacy/privacy-middleware.cjs'),
    scope: require('./privacy/scope-filter.cjs'),
    retention: require('./privacy/retention.cjs'),
    api: require('./privacy/privacy-api.cjs'),
  };
} catch (e) {
  console.error('[读书声] 隐私模块加载失败，读书声功能降级为未启用：' + e.message);
  privacy = null;
}
const readingOn = () => READING_ENABLED && !!privacy;

const TABLES = [
  'announcements', 'classroom_groups', 'classroom_teachers', 'classrooms',
  'client_download', 'delete_audit_logs', 'homework', 'inbox_messages',
  'message_groups', 'message_templates', 'messages', 'operation_logs',
  'period_times', 'remote_commands', 'schedule', 'schedule_adjustments',
  'file_transfers', 'subjects', 'system_config', 'timetable', 'user_group_members',
  'user_groups', 'user_terms', 'users',
  // 授权信息台账：管理员集中维护各授权项状态与基础信息
  'license_grants',
  // 学校与年级（管理员自定义维护，年级归属于学校）
  'schools', 'grades',
  // 读书声激励与数据看板（Q2 隐私合规：三表全为聚合指标，无音频字段）
  'reading_rules', 'reading_events', 'reading_daily',
];

// 文件传输校验规则：服务端为唯一事实来源，通过 /config.js 下发给前端，
// 保证前端提示与服务端拒绝的边界完全一致。
const FILE_RULES = {
  maxBytes: 50 * 1024 * 1024,
  maxFileNameLength: 120,
  allowedExtensions: [
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp',
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv',
    'zip', 'rar', '7z', 'mp3', 'wav', 'm4a', 'mp4', 'webm',
  ],
  maxFilesPerSend: 1,
};

const DEFAULT_SUBJECTS = [
  '语文', '数学', '英语', '物理', '化学', '生物', '历史', '地理',
  '政治', '体育', '音乐', '美术', '信息技术', '自习', '班会',
];
const DEFAULT_PERIOD_TIMES = [
  ['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
  ['14:00', '14:45'], ['14:55', '15:40'], ['16:00', '16:45'], ['19:00', '19:45'],
  ['19:55', '20:40'], ['20:50', '21:35'], ['21:45', '22:30'], ['22:40', '23:25'],
];

const ALL_PERMISSIONS = [
  'send_message', 'manage_classroom', 'view_own_messages', 'bulk_message',
  'search_message', 'view_stats', 'remote_control', 'manage_users',
  'audit_message', 'view_logs', 'publish_announcement', 'export_data',
  'manage_all_classrooms', 'view_all_messages', 'system_config',
  'manage_permissions', 'delete_message', 'hard_delete_message',   'view_delete_audit',
  'view_licenses',
  // 读书声激励与数据看板（Q2）
  'manage_reading_rules', 'view_reading_stats',
];

const DEFAULT_CONFIG = {
  port: 8080,
  anonKey: 'teacher-shout-local-anon-key',
  admin: { username: 'admin', password: 'admin123', displayName: '系统管理员' },
};

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

function nowISO() { return new Date().toISOString(); }
function uid(prefix) {
  return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + crypto.randomBytes(5).toString('hex');
}
function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

function loadJSON(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.error('[配置] 读取失败：' + file + ' → ' + e.message);
    return fallback;
  }
}

const cfg = Object.assign({}, DEFAULT_CONFIG, loadJSON(CONFIG_FILE, {}));
cfg.admin = Object.assign({}, DEFAULT_CONFIG.admin, cfg.admin || {});
// 读书声集成开关：默认开启；如需回滚，把 config.json 的 reading.enabled 设为 false 即可，
// 不影响任何原有表、接口与客户端帧循环（对应方案"不破坏原有功能"约束）。
const READING_ENABLED = !(cfg.reading && cfg.reading.enabled === false);
const PORT = Number(process.env.PORT || cfg.port) || 8080;
const ANON_KEY = cfg.anonKey || DEFAULT_CONFIG.anonKey;
const HOST = '0.0.0.0';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function seedDatabase() {
  const t = nowISO();
  const db = {};
  for (const table of TABLES) db[table] = [];
  db.users = [{
    id: 'u_admin_0001',
    username: String(cfg.admin.username || 'admin'),
    password_hash: String(cfg.admin.password || 'admin123'),
    display_name: String(cfg.admin.displayName || '系统管理员'),
    role: 'admin',
    permissions: ALL_PERMISSIONS.slice(),
    classroom_ids: [],
    status: 'active',
    school: '',
    notes: '局域网版初始管理员，请登录后修改密码',
    managed_grade: '',
    subject: '',
    grade: '',
    created_at: t,
    last_login_at: null,
  }];
  db.system_config = [{
    id: 1,
    encryption_enabled: false,
    message_retention_days: 90,
    heartbeat_interval_seconds: 30,
    audit_mode_enabled: false,
    rate_limit_per_minute: 10,
    auto_clean_enabled: false,
    donation_qrcode_url: '',
    donation_description: '',
    donation_visible: true,
    current_week: 0,
    updated_at: t,
  }];
  db.user_terms = [{
    id: 1,
    content: '欢迎使用教师喊话系统（局域网版）。请文明使用，勿发布与教学无关的内容。',
    updated_at: t,
    updated_by: 'system',
  }];
  db.client_download = [{
    id: 1,
    download_url: '/downloads/client-setup.exe',
    file_name: '教师喊话系统客户端 Setup 1.0.0.exe',
    description: '教室一体机客户端（局域网版安装包，默认使用服务端最新客户端安装包）',
    version: '1.0.0',
    updated_at: t,
  }];
  db.subjects = DEFAULT_SUBJECTS.map((name, i) => ({
    id: 'sub_' + String(i + 1).padStart(3, '0'),
    name, sort_order: i + 1, created_at: t,
  }));
  db.period_times = DEFAULT_PERIOD_TIMES.map((pair, i) => ({
    id: 'period_' + (i + 1), period: i + 1,
    start_time: pair[0], end_time: pair[1], updated_at: t,
  }));
  // 读书声：默认规则（阈值 60dB / 持续 5s 为方案占位值，Q1 定标后可改）
  db.reading_rules = [defaultReadingRule(t)];
  db.reading_events = [];
  db.reading_daily = [];
  return db;
}

// 读书声默认规则工厂：字段口径严格对齐 privacy-middleware 的 reading_rules 白名单。
// scope=school(全校) / grade(本年级，需填 grade)；阈值与时长为方案 Q1 占位值，定标后可改。
function defaultReadingRule(ts) {
  const now = ts || nowISO();
  return {
    id: 'reading_rule_default',
    scope: 'school', grade: '', school_id: '',
    threshold_db: 60, hold_seconds: 5, window_seconds: 30,
    frame_ratio: 0.6, cooldown_seconds: 10,
    max_rewards_per_session: 5, active_windows: '', time_windows: '',
    enabled: true, updated_by: 'system',
    created_at: now, updated_at: now,
  };
}

/* ── 读书时段基础工具：1=周一 … 7=周日，按服务端本地时间结算 ───────────── */
function localDateKey(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - (x.getDay() + 6) % 7);
  return x;
}
function hhmmToMin(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
  if (!m) return -1;
  const h = Number(m[1]), mi = Number(m[2]);
  return (h > 23 || mi > 59) ? -1 : h * 60 + mi;
}
function isoDay(d) { return (d.getDay() + 6) % 7 + 1; }
function normalizeWindow(w, index) {
  if (!w || typeof w !== 'object') return null;
  const days = Array.isArray(w.days) ? w.days.map(Number).filter(d => d >= 1 && d <= 7) : [];
  const start = String(w.start || ''), end = String(w.end || '');
  if (!days.length || hhmmToMin(start) < 0 || hhmmToMin(end) < 0) return null;
  return {
    id: String(w.id || ('window_' + index)),
    days: Array.from(new Set(days)).sort((a, b) => a - b),
    start, end, autoStage: w.autoStage !== false, enabled: w.enabled !== false,
  };
}
function parseRuleWindows(rule) {
  let list = [];
  try {
    const raw = rule && rule.time_windows;
    const parsed = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw;
    if (Array.isArray(parsed)) list = parsed;
  } catch (_) { /* 老库字段非 JSON，按 active_windows 兼容 */ }
  if (!list.length && rule && rule.active_windows) {
    list = String(rule.active_windows).split(',').map((seg, i) => {
      const m = String(seg).trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
      if (!m) return null;
      const p = n => String(Number(n)).padStart(2, '0');
      return { id: 'legacy_' + i, days: [1, 2, 3, 4, 5], start: p(m[1]) + ':' + m[2], end: p(m[3]) + ':' + m[4], autoStage: true, enabled: true };
    });
  }
  return list.map(normalizeWindow).filter(Boolean);
}
function windowLabel(w) {
  const names = ['一', '二', '三', '四', '五', '六', '日'];
  return '周' + w.days.map(d => names[d - 1]).join('') + ' ' + w.start + '–' + w.end;
}
function windowContains(w, date) {
  if (w.days.indexOf(isoDay(date)) === -1) return false;
  const mins = date.getHours() * 60 + date.getMinutes();
  const s = hhmmToMin(w.start), e = hhmmToMin(w.end);
  if (e > s) return mins >= s && mins < e;
  if (e < s) return mins >= s || mins < e;
  return false;
}
function nextWindowAt(w, now) {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let offset = 0; offset <= 7; offset++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
    if (w.days.indexOf(isoDay(d)) === -1) continue;
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(hhmmToMin(w.start) / 60), hhmmToMin(w.start) % 60);
    if (at.getTime() > now.getTime()) return at;
  }
  return null;
}

/** 服务端为规则与时段唯一事实来源：返回当前窗口、下一次窗口与剩余分钟 */
function readingSchedule(grade, schoolId) {
  const now = new Date();
  const rule = resolveReadingRule(grade, schoolId);
  const windows = parseRuleWindows(rule).filter(w => w.autoStage !== false);
  const current = windows.find(w => windowContains(w, now)) || null;
  let next = null, nextAt = null;
  for (const w of windows) {
    const at = nextWindowAt(w, now);
    if (at && (!nextAt || at.getTime() < nextAt.getTime())) { next = w; nextAt = at; }
  }
  const minsNow = now.getHours() * 60 + now.getMinutes();
  const s = current ? hhmmToMin(current.start) : 0, e = current ? hhmmToMin(current.end) : 0;
  const minutesLeft = current ? Math.max(0, e > s ? e - minsNow : 24 * 60 - minsNow + e) : 0;
  return {
    grade: String(grade || ''), serverTime: now.toISOString(),
    inWindow: !!current,
    currentWindow: current ? { ...current, label: windowLabel(current) } : null,
    nextWindow: next ? { ...next, label: windowLabel(next) } : null,
    nextWindowAt: nextAt ? nextAt.toISOString() : null,
    minutesLeft,
    rule: {
      id: rule.id || '', scope: rule.scope || 'school', grade: rule.grade || '', schoolId: rule.school_id || '',
      thresholdDb: Number(rule.threshold_db) || 60, holdSeconds: Number(rule.hold_seconds) || 5,
      windowSeconds: Number(rule.window_seconds) || 30, frameRatio: Number(rule.frame_ratio) || 0.6,
      cooldownSeconds: Number(rule.cooldown_seconds) || 10,
      maxRewardsPerSession: Number(rule.max_rewards_per_session) || 5,
      activeWindows: rule.active_windows || '', timeWindows: parseRuleWindows(rule),
      enabled: rule.enabled !== false,
      updatedBy: rule.updated_by || '', updatedAt: rule.updated_at || '', createdAt: rule.created_at || '',
    },
  };
}
function resolveReadingRule(grade, schoolId) {
  const list = Array.isArray(db.reading_rules) ? db.reading_rules.filter(r => r.enabled !== false) : [];
  const g = String(grade || '').trim();
  if (g) {
    const hit = list.find(r => r.scope === 'grade' && String(r.grade || '') === g);
    if (hit) return hit;
  }
  return list.find(r => r.scope === 'school') || defaultReadingRule(nowISO());
}
/** 达标事件落库后同步日聚合；明细可删，日聚合长期保留 */
function upsertReadingDaily(row) {
  if (!readingOn() || !row || !row.classroom_id) return;
  const date = localDateKey(new Date(row.triggered_at || nowISO()));
  const id = (row.school_id || 'na') + '|' + (row.grade || '') + '|' + row.classroom_id + '|' + date;
  const list = Array.isArray(db.reading_daily) ? db.reading_daily : (db.reading_daily = []);
  let agg = list.find(x => x.id === id) || list.find(x => x.classroom_id === row.classroom_id && x.grade === row.grade && x.date === date);
  if (!agg) {
    agg = {
      id, classroom_id: row.classroom_id, grade: row.grade || '', school_id: row.school_id || '',
      date, times: 0, hold_minutes: 0, peak_db: 0, avg_db_weighted: 0, updated_at: nowISO(),
    };
    list.push(agg);
  }
  const oldTimes = Number(agg.times) || 0;
  agg.times = oldTimes + 1;
  agg.hold_minutes = Math.round(((Number(agg.hold_minutes) || 0) + (Number(row.hold_seconds) || 0) / 60) * 100) / 100;
  agg.peak_db = Math.max(Number(agg.peak_db) || 0, Number(row.peak_db) || 0);
  agg.avg_db_weighted = Math.round(((Number(agg.avg_db_weighted) || 0) * oldTimes + (Number(row.avg_db) || 0)) / agg.times * 10) / 10;
  agg.updated_at = nowISO();
  scheduleSave();
}
/** 名次口径：达标次数降序 → 累计时长降序 → 班级名升序；仅聚合指标
 *  本年级全部班级都会上榜（0 次也列出），避免"暂无达标 = 整块空白"让人误以为排行坏了。 */
function readingRankings(grade, grain) {
  const g = String(grade || '').trim();
  const now = new Date();
  const start = grain === 'week' ? mondayOf(now)
    : grain === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const nameMap = {}, gradeMap = {};
  const agg = new Map();
  (db.classrooms || []).forEach(c => {
    const cid = String(c.id || '');
    nameMap[cid] = c.name || cid;
    gradeMap[cid] = String(c.grade || '').trim();
    if (g && gradeMap[cid] === g) agg.set(cid, { times: 0, hold: 0, peak: 0 });
  });
  for (const e of (db.reading_events || [])) {
    const cid = String(e.classroom_id || '');
    // 年级匹配：优先事件自身 grade；历史/自动识别不全时按教室归属年级兜底
    if (g && String(e.grade || '').trim() !== g && gradeMap[cid] !== g) continue;
    const ts = new Date(e.triggered_at || '').getTime();
    if (!isFinite(ts) || ts < start.getTime() || ts > now.getTime()) continue;
    const cur = agg.get(cid) || { times: 0, hold: 0, peak: 0 };
    cur.times += 1;
    cur.hold += Number(e.hold_seconds) || 0;
    cur.peak = Math.max(cur.peak, Number(e.peak_db) || 0);
    agg.set(cid, cur);
  }
  const items = Array.from(agg.entries()).map(([id, v]) => ({
    classroomId: id, classroomName: nameMap[id] || id,
    times: v.times, holdMinutes: Math.round(v.hold / 60 * 10) / 10, peakDb: Math.round(v.peak * 10) / 10,
  })).sort((a, b) => b.times - a.times || b.holdMinutes - a.holdMinutes || a.classroomName.localeCompare(b.classroomName, 'zh-CN'));
  items.forEach((x, i) => { x.rank = i + 1; });
  const activeClasses = items.filter(x => x.times > 0).length;
  const label = grain === 'week' ? '本周（' + localDateKey(start) + ' 起）'
    : grain === 'month' ? localDateKey(now).slice(0, 7) + ' 月' : localDateKey(now);
  return { grade: g, grain, generatedAt: now.toISOString(), label, totalClasses: items.length, activeClasses, items };
}

let db = loadJSON(DB_FILE, null);
if (!db || typeof db !== 'object') {
  db = seedDatabase();
  saveDatabaseNow();
}
// 老数据库升级：新表首次出现时填入默认值；若用户已清空则保持空状态
const tSeed = nowISO();
if (!Array.isArray(db.subjects)) {
  db.subjects = DEFAULT_SUBJECTS.map((name, i) => ({
    id: 'sub_' + String(i + 1).padStart(3, '0'),
    name, sort_order: i + 1, created_at: tSeed,
  }));
}
if (!Array.isArray(db.period_times)) {
  db.period_times = DEFAULT_PERIOD_TIMES.map((pair, i) => ({
    id: 'period_' + (i + 1), period: i + 1,
    start_time: pair[0], end_time: pair[1], updated_at: tSeed,
  }));
}
for (const table of TABLES) {
  if (!Array.isArray(db[table])) db[table] = [];
}
// 老库升级：读书声三表首次出现时给一条默认规则；事件/聚合保持空。
if (readingOn() && Array.isArray(db.reading_rules) && db.reading_rules.length === 0) {
  db.reading_rules = [defaultReadingRule(tSeed)];
}

// ── 只增不减的累计计数器 ────────────────────────────────────────────────
// 统计口径要求：文件发送量、作业布置量即使记录被物理删除，计数也不得减少。
// 因此以独立累计计数器为准（不在 REST 表白名单内，前端无法直接改写）：
//   - 老库升级时，用当前实际记录数作为初始基线；
//   - 之后每次真正 INSERT 一条文件/作业记录，累计 +1；DELETE 时不回退。
// 报表展示：累计值 = counter；当前值 = 现存记录数；已删 = 累计 - 现存。
const COUNTER_KEYS = { file: 'file_send_total', homework: 'homework_assign_total' };
if (!db.stats_counters || typeof db.stats_counters !== 'object') db.stats_counters = {};
if (typeof db.stats_counters[COUNTER_KEYS.file] !== 'number') {
  db.stats_counters[COUNTER_KEYS.file] = Array.isArray(db.file_transfers) ? db.file_transfers.length : 0;
}
if (typeof db.stats_counters[COUNTER_KEYS.homework] !== 'number') {
  db.stats_counters[COUNTER_KEYS.homework] = Array.isArray(db.homework) ? db.homework.length : 0;
}
function bumpCounter(counterKey) {
  db.stats_counters[counterKey] = (Number(db.stats_counters[counterKey]) || 0) + 1;
}

let saveTimer = null;
function saveDatabaseNow() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { saveDatabaseNow(); } catch (e) { console.error('[数据] 保存失败：' + e.message); }
  }, 200);
}
process.on('SIGINT', () => { flushAndExit(); });
process.on('SIGTERM', () => { flushAndExit(); });
function flushAndExit() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  try { saveDatabaseNow(); } catch (_) { /* ignore */ }
  console.log('\n[服务] 已停止，数据已保存。');
  process.exit(0);
}

// 老数据库升级：为已有管理员补齐新增权限（不覆盖其已有自定义权限）
{
  let permChanged = false;
  for (const u of (Array.isArray(db.users) ? db.users : [])) {
    if (u && u.role === 'admin' && Array.isArray(u.permissions) && !u.permissions.includes('view_licenses')) {
      u.permissions.push('view_licenses');
      permChanged = true;
    }
  }
  if (permChanged) {
    try { saveDatabaseNow(); console.log('[升级] 已为管理员补齐授权信息查看权限。'); }
    catch (e) { console.error('[升级] 权限补齐保存失败：' + e.message); }
  }
}

/* ------------------------------------------------------------------ */
/* 实时推送：轻量 WebSocket + Phoenix 协议                              */
/* ------------------------------------------------------------------ */

const wsClients = new Set();

function wsAccept(key) {
  return crypto.createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
}

function encodeFrame(str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function createWsPeer(socket) {
  const peer = {
    socket,
    simple: false,           // 局域网客户端的简化协议标记
    vsn: '2.0.0',
    tables: new Set(),
    topics: new Map(),       // topic -> { postgresChanges: [{id,event,schema,table,filter}], bindings: [] }
    alive: true,
    buffer: Buffer.alloc(0),
    send(obj) {
      if (socket.destroyed) return;
      // 局域网简化协议客户端直接收对象帧，不能套 Phoenix 数组帧。
      let frame;
      if (this.simple) {
        frame = obj;
      } else if (this.vsn === '1.0.0') {
        frame = obj;
      } else {
        // Supabase Realtime v2 使用 Phoenix 数组帧：[join_ref, ref, topic, event, payload]
        frame = [obj.join_ref === undefined ? null : obj.join_ref, obj.ref === undefined ? null : obj.ref, obj.topic || 'phoenix', obj.event, obj.payload];
      }
      try { socket.write(encodeFrame(JSON.stringify(frame))); } catch (_) { /* ignore */ }
    },
    close() {
      if (socket.destroyed) return;
      try { socket.end(Buffer.from([0x88, 0x00])); } catch (_) { /* ignore */ }
    },
  };
  socket.on('data', chunk => {
    peer.buffer = Buffer.concat([peer.buffer, chunk]);
    while (peer.buffer.length >= 2) {
      const b0 = peer.buffer[0];
      const b1 = peer.buffer[1];
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (peer.buffer.length < 4) return;
        len = peer.buffer.readUInt16BE(2); offset = 4;
      } else if (len === 127) {
        if (peer.buffer.length < 10) return;
        const big = peer.buffer.readBigUInt64BE(2);
        if (big > 64n * 1024n * 1024n) { peer.close(); return; }
        len = Number(big); offset = 10;
      }
      const maskBytes = masked ? 4 : 0;
      if (peer.buffer.length < offset + maskBytes + len) return;
      const mask = masked ? peer.buffer.subarray(offset, offset + 4) : null;
      const payload = Buffer.from(peer.buffer.subarray(offset + maskBytes, offset + maskBytes + len));
      if (masked) {
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      }
      peer.buffer = peer.buffer.subarray(offset + maskBytes + len);
      const opcode = b0 & 0x0f;
      if (opcode === 0x8) { peer.close(); return; }
      if (opcode === 0x9) {
        try { socket.write(Buffer.from([0x8a, 0x80, 0, 0, 0, 0])); } catch (_) { /* ignore */ }
        continue;
      }
      if (opcode !== 0x1 && opcode !== 0x2) continue;
      let msg;
      try {
        const parsed = JSON.parse(payload.toString('utf8'));
        msg = Array.isArray(parsed)
          ? { join_ref: parsed[0], ref: parsed[1], topic: parsed[2], event: parsed[3], payload: parsed[4] }
          : parsed;
      } catch (_) { continue; }
      if (peer.simple) {
        if (msg && msg.type === 'subscribe' && Array.isArray(msg.tables)) {
          for (const t of msg.tables) peer.tables.add(String(t));
          peer.send({ type: 'subscribed', tables: Array.from(peer.tables) });
        }
        continue;
      }
      handlePhoenix(peer, msg);
    }
  });
  socket.on('error', () => {});
  socket.on('close', () => { wsClients.delete(peer); });
  return peer;
}

function reply(peer, msg, payload) {
  peer.send({
    topic: msg.topic || 'phx',
    event: 'phx_reply',
    payload: payload || { status: 'ok', response: {} },
    ref: msg.ref,
    join_ref: msg.join_ref,
  });
}

function handlePhoenix(peer, msg) {
  const event = msg.event;
  if (event === 'heartbeat' || event === 'phx_heartbeat') {
    peer.alive = true;
    reply(peer, msg, { status: 'ok', response: {} });
    return;
  }
  if (event === 'phx_join') {
    const topic = String(msg.topic || '');
    const config = (msg.payload && msg.payload.config) || {};
    const changes = Array.isArray(config.postgres_changes) ? config.postgres_changes.map((c, i) => ({
      id: c.id || (i + 1),
      event: c.event || '*',
      schema: c.schema || 'public',
      table: c.table,
      filter: c.filter,
    })) : [];
    peer.topics.set(topic, {
      postgresChanges: changes,
      bindings: Array.isArray(msg.payload && msg.payload.bindings) ? msg.payload.bindings : [],
    });
    reply(peer, msg, { status: 'ok', response: { postgres_changes: changes } });
    return;
  }
  if (event === 'phx_leave') {
    peer.topics.delete(String(msg.topic || ''));
    reply(peer, msg, { status: 'ok', response: {} });
    return;
  }
  reply(peer, msg, { status: 'ok', response: {} });
}

/** 向所有订阅了指定表的客户端广播变更 */
function broadcastChange(table, eventType, newRow, oldRow) {
  if (wsClients.size === 0) return;
  const payload = {
    schema: 'public',
    table,
    commit_timestamp: nowISO(),
    eventType,
    new: eventType === 'DELETE' ? {} : newRow || {},
    old: eventType === 'INSERT' ? {} : oldRow || {},
    errors: null,
  };
  const text = JSON.stringify(payload);
  for (const peer of wsClients) {
    if (peer.simple) {
      if (peer.tables.has(table)) {
        peer.send({ type: 'change', table, eventType, new: payload.new, old: payload.old, at: payload.commit_timestamp });
      }
      continue;
    }
    for (const [topic, sub] of peer.topics.entries()) {
      const matched = sub.postgresChanges.some(c =>
        c.table === table &&
        (c.event === '*' || c.event === eventType.toLowerCase() || c.event === eventType)
      );
      if (!matched) continue;
      for (const change of sub.postgresChanges.filter(c => c.table === table)) {
        if (peer.vsn === '1.0.0') {
          // v1 客户端通过 payload.ref 关联订阅
          peer.send({
            topic, event: 'postgres_changes',
            payload: Object.assign({}, payload, { ref: change.id }),
            ref: null,
          });
        } else {
          // v2 客户端通过 payload.ids 关联订阅，并从 payload.data 还原记录
          const newRow = payload.new || {};
          const oldRow = payload.old || {};
          const columnNames = Array.from(new Set([
            ...Object.keys(newRow), ...Object.keys(oldRow),
          ]));
          peer.send({
            topic, event: 'postgres_changes', ref: null,
            payload: {
              ids: [change.id],
              data: {
                schema: 'public',
                table,
                commit_timestamp: payload.commit_timestamp,
                type: eventType,
                record: newRow,
                old_record: oldRow,
                columns: columnNames.map(name => ({ name, type: 'text' })),
                errors: null,
              },
            },
          });
        }
      }
      void text;
    }
  }
}

/* ------------------------------------------------------------------ */
/* PostgREST 兼容查询                                                  */
/* ------------------------------------------------------------------ */

const RESERVED_KEYS = new Set(['select', 'order', 'limit', 'offset', 'columns']);

function parsePgArray(raw) {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (s.startsWith('{') && s.endsWith('}')) {
    s = s.slice(1, -1);
    if (!s) return [];
    return s.split(',').map(v => v.trim().replace(/^"|"$/g, '').replace(/^'|'$/g, ''));
  }
  if (s.startsWith('(') && s.endsWith(')')) {
    s = s.slice(1, -1);
    if (!s) return [];
    return s.split(',').map(v => v.trim().replace(/^"|"$/g, '').replace(/^'|'$/g, ''));
  }
  if (s.startsWith('[')) {
    try { return JSON.parse(s); } catch (_) { return [s]; }
  }
  return [s];
}

function parseFilters(searchParams) {
  const filters = [];
  for (const [key, raw] of searchParams.entries()) {
    if (RESERVED_KEYS.has(key)) continue;
    if (key === 'or') {
      // or=(a.eq.1,b.eq.2)
      let s = String(raw).trim();
      if (s.startsWith('(') && s.endsWith(')')) s = s.slice(1, -1);
      const ors = s.split(',').map(part => parseSingleFilter(part));
      filters.push({ kind: 'or', conditions: ors });
      continue;
    }
    filters.push(parseSingleFilter(key + '=' + raw));
  }
  return filters;
}

function parseSingleFilter(expr) {
  const idx = expr.indexOf('=');
  const column = decodeURIComponent(expr.slice(0, idx));
  let value = expr.slice(idx + 1);
  let op = 'eq';
  let negated = false;
  if (value.startsWith('not.')) { negated = true; value = value.slice(4); }
  const dot = value.indexOf('.');
  if (dot > 0) {
    const maybeOp = value.slice(0, dot);
    if (['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'cs', 'ov', 'match', 'contains'].includes(maybeOp)) {
      op = maybeOp === 'contains' ? 'cs' : maybeOp;
      value = value.slice(dot + 1);
    }
  }
  if (op === 'in' || op === 'cs' || op === 'ov') value = parsePgArray(value);
  if (value === 'null') value = null;
  else if (value === 'true') value = true;
  else if (value === 'false') value = false;
  else if (typeof value === 'string' && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
    value = value.slice(1, -1);
  }
  return { column, op, value, negated };
}

function valueOf(row, column) {
  if (column.includes('.')) {
    return column.split('.').reduce((o, k) => (o == null ? undefined : o[k]), row);
  }
  return row[column];
}

// REST 查询参数均为字符串，数字列（如 user_terms.id = 1）做 eq/neq 时需兼容数字与数字字符串
function equalLoose(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a === 'number' && typeof b === 'string' && b.trim() !== '' && Number.isFinite(Number(b))) return a === Number(b);
  if (typeof b === 'number' && typeof a === 'string' && a.trim() !== '' && Number.isFinite(Number(a))) return Number(a) === b;
  return false;
}

function compareCondition(row, cond) {
  const actual = valueOf(row, cond.column);
  let result = false;
  const { op, value } = cond;
  if (op === 'is') {
    result = value === null ? (actual == null) : (actual === value);
  } else if (op === 'in') {
    const arr = Array.isArray(value) ? value : [value];
    result = Array.isArray(actual) ? actual.some(v => arr.includes(v)) : arr.includes(actual);
  } else if (op === 'cs' || op === 'contains') {
    const arr = Array.isArray(value) ? value : parsePgArray(value) || [value];
    const act = Array.isArray(actual) ? actual : parsePgArray(actual) || [actual];
    result = arr.every(v => act.includes(v));
  } else if (op === 'ov') {
    const arr = Array.isArray(value) ? value : [value];
    const act = Array.isArray(actual) ? actual : [actual];
    result = arr.some(v => act.includes(v));
  } else if (op === 'like' || op === 'ilike') {
    const pattern = String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
    const re = new RegExp('^' + pattern + '$', op === 'ilike' ? 'i' : '');
    result = re.test(String(actual == null ? '' : actual));
  } else if (op === 'gt') result = actual > value;
  else if (op === 'gte') result = actual >= value;
  else if (op === 'lt') result = actual < value;
  else if (op === 'lte') result = actual <= value;
  else if (op === 'neq') result = !equalLoose(actual, value);
  else result = equalLoose(actual, value) || (Array.isArray(actual) && actual.some(v => equalLoose(v, value)));
  return cond.negated ? !result : result;
}

function matchesFilters(row, filters) {
  return filters.every(f => {
    if (f.kind === 'or') return f.conditions.some(c => compareCondition(row, c));
    return compareCondition(row, f);
  });
}

function applyOrder(rows, orderParam) {
  if (!orderParam) return rows;
  const specs = String(orderParam).split(',').map(s => s.trim().split('.'));
  return rows.slice().sort((a, b) => {
    for (const [col, dir] of specs) {
      const av = valueOf(a, col), bv = valueOf(b, col);
      let r = 0;
      if (av == null && bv == null) r = 0;
      else if (av == null) r = -1;
      else if (bv == null) r = 1;
      else if (typeof av === 'number' && typeof bv === 'number') r = av - bv;
      else r = String(av).localeCompare(String(bv), 'zh-CN');
      if (r !== 0) return dir === 'desc' ? -r : r;
    }
    return 0;
  });
}

function selectColumns(row, selectParam) {
  if (!selectParam || selectParam === '*') return row;
  if (String(selectParam).includes('(')) return row; // 关联查询原样返回
  const cols = String(selectParam).split(',').map(s => s.trim()).filter(Boolean);
  const out = {};
  for (const c of cols) if (Object.prototype.hasOwnProperty.call(row, c)) out[c] = row[c];
  return out;
}

function sendJson(res, status, body, extraHeaders) {
  const text = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,PUT,OPTIONS',
    'Access-Control-Expose-Headers': 'Content-Range,Range,Preferences-Applied',
  }, extraHeaders || {}));
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > 250 * 1024 * 1024) { reject(new Error('请求体过大（最大 250MB）')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function handleRest(req, res, url) {
  const restPath = url.pathname.replace(/^\/rest\/v1\/?/, '');
  const segments = restPath.split('/').filter(Boolean).map(decodeURIComponent);
  const table = segments[0];
  if (!TABLES.includes(table)) {
    sendJson(res, 404, { message: '本地数据库没有这张表：' + table, code: '42P01' });
    return;
  }
  const sp = url.searchParams;
  const filters = parseFilters(sp);
  const prefer = String(req.headers['prefer'] || '');
  const rows = db[table];
  const isReadingTable = readingOn() && privacy.middleware.FIELD_TYPES[table];
  // 年级规则写权限：仅年级级长可维护，且只能维护本年级规则；全校默认规则只读。身份来自请求头。
  const rulePrincipal = table === 'reading_rules' && readingOn() ? readingPrincipal(req, url) : null;
  function rejectRuleScope(items) {
    if (!rulePrincipal || rulePrincipal.role !== 'grade_leader') {
      return sendJson(res, 403, { message: '读书规则仅年级级长可维护', code: 'READING_SCOPE' }), true;
    }
    const managed = String(rulePrincipal.managed_grade || '').trim();
    if (!managed) {
      return sendJson(res, 403, { message: '当前级长未绑定所辖年级，无法维护读书规则', code: 'READING_SCOPE' }), true;
    }
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (item.scope === 'school' || String(item.grade || '') !== managed) {
        return sendJson(res, 403, { message: '级长只能维护本年级读书规则', code: 'READING_SCOPE' }), true;
      }
    }
    return null;
  }

  if (req.method === 'GET') {
    let result = rows.filter(r => matchesFilters(r, filters));
    // 读书声读接口：按白名单列脱敏，select=* 也带不出内部字段
    if (isReadingTable) result = privacy.middleware.sanitizeRead(table, result, privacy.cfg.report);
    result = applyOrder(result, sp.get('order'));
    const total = result.length;
    const offset = Math.max(0, Number(sp.get('offset') || 0) || 0);
    const limit = sp.has('limit') ? Math.max(0, Number(sp.get('limit')) || 0) : result.length;
    result = result.slice(offset, offset + limit);
    const accept = String(req.headers.accept || '');
    const extra = { 'Content-Range': `0-${Math.max(0, total - 1)}/${total}` };
    if (accept.includes('vnd.pgrst.object+json')) {
      if (!result.length) {
        sendJson(res, 406, { message: '0 rows', code: 'PGRST116', details: 'The result contains 0 rows', hint: null });
        return;
      }
      sendJson(res, 200, selectColumns(result[0], sp.get('select')), extra);
      return;
    }
    sendJson(res, 200, result.map(r => selectColumns(r, sp.get('select'))), extra);
    return;
  }

  const raw = await readBody(req);
  let body = null;
  if (raw.length) {
    try { body = JSON.parse(raw.toString('utf8')); }
    catch (e) { sendJson(res, 400, { message: 'JSON 解析失败：' + e.message, code: '22P02' }); return; }
  }

  if (req.method === 'POST') {
    let incoming = Array.isArray(body) ? body : (body ? [body] : []);
    // 读书声写接口：落库前最后一道闸——字段白名单/违禁模式/类型范围，违规 422。
    if (isReadingTable) {
      const checked = privacy.middleware.validateWrite(table, incoming, privacy.cfg.report);
      if (!checked.ok) { sendJson(res, checked.status || 422, { message: checked.message, code: 'READING_VALIDATION' }); return; }
      incoming = checked.data;
    }
    // 仅读书规则写入需要年级级长鉴权；其他表（消息/作业/文件/公告等）不得套用此校验。
    if (table === 'reading_rules' && rejectRuleScope(incoming)) return;
    const upsert = prefer.includes('resolution=merge-duplicates');
    const out = [];
    for (const item of incoming) {
      const row = Object.assign({}, item);
      if (!row.id) row.id = uid('row');
      const idx = rows.findIndex(r => r.id === row.id);
      if (idx >= 0) {
        const old = rows[idx];
        rows[idx] = Object.assign({}, old, row);
        out.push(rows[idx]);
        broadcastChange(table, 'UPDATE', rows[idx], old);
      } else if (upsert && rows.some(r => r.device_token && row.device_token && r.device_token === row.device_token)) {
        const old = rows.find(r => r.device_token === row.device_token);
        Object.assign(old, row);
        out.push(old);
        broadcastChange(table, 'UPDATE', old, old);
      } else {
        if (!row.created_at) row.created_at = nowISO();
        // 单校模式兜底：客户端未配置 readingSchoolId 时上报 school_id 为空串，
        // 由服务端按本年级规则的所属学校/本校补全，避免 422 拒收导致排行恒为 0。
        if (table === 'reading_events' && !row.school_id) {
          const rr = resolveReadingRule(row.grade, '');
          row.school_id = String((rr && rr.school_id) ||
            (Array.isArray(db.schools) && db.schools[0] && db.schools[0].id) || 'school_local');
        }
        rows.push(row);
        // 只增不减累计：文件发送、作业布置在新记录插入时 +1；物理删除不回退
        if (table === 'file_transfers') bumpCounter(COUNTER_KEYS.file);
        if (table === 'homework') bumpCounter(COUNTER_KEYS.homework);
        if (table === 'reading_events') upsertReadingDaily(row);
        out.push(row);
        broadcastChange(table, 'INSERT', row, {});
      }
    }
    scheduleSave();
    if (prefer.includes('return=representation')) {
      const safe = isReadingTable ? privacy.middleware.sanitizeRead(table, out, privacy.cfg.report) : out;
      sendJson(res, 201, safe);
    }
    else { res.writeHead(201, { 'Access-Control-Allow-Origin': '*' }); res.end(); }
    return;
  }

  if (req.method === 'PATCH' || req.method === 'PUT') {
    let patch = body || {};
    // 读书声 PATCH：部分字段更新，只校验"违禁字段名 + 白名单字段"，不套必填规则
    if (isReadingTable && patch && typeof patch === 'object' && !Array.isArray(patch)) {
      const types = privacy.middleware.FIELD_TYPES[table];
      const forbidden = privacy.cfg.report.forbidden_field_patterns || [];
      for (const key of Object.keys(patch)) {
        if (privacy.middleware.isForbidden(key, forbidden) || !(key in types)) {
          sendJson(res, 422, { message: '白名单外/违禁字段：' + key, code: 'READING_VALIDATION' }); return;
        }
      }
    }
    if (table === 'reading_rules') {
      const targets = rows.filter(r => matchesFilters(r, filters));
      if (rejectRuleScope(targets)) return;
      // 局部启停只带 enabled，不能因缺少 grade 被误拒；仅在显式改作用域/年级时复核合并结果。
      if ('scope' in patch || 'grade' in patch) {
        if (rejectRuleScope(targets.map(t => Object.assign({}, t, patch)))) return;
      }
    }
    const out = [];
    for (let i = 0; i < rows.length; i++) {
      if (!matchesFilters(rows[i], filters)) continue;
      const old = rows[i];
      rows[i] = Object.assign({}, old, patch);
      out.push(rows[i]);
      broadcastChange(table, 'UPDATE', rows[i], old);
    }
    scheduleSave();
    if (prefer.includes('return=representation')) {
      const safe = isReadingTable ? privacy.middleware.sanitizeRead(table, out, privacy.cfg.report) : out;
      sendJson(res, 200, safe);
    }
    else { res.writeHead(204, { 'Access-Control-Allow-Origin': '*' }); res.end(); }
    return;
  }

  if (req.method === 'DELETE') {
    if (table === 'reading_rules' && rejectRuleScope(rows.filter(r => matchesFilters(r, filters)))) return;
    const removed = rows.filter(r => matchesFilters(r, filters));
    db[table] = rows.filter(r => !matchesFilters(r, filters));
    for (const r of removed) broadcastChange(table, 'DELETE', {}, r);
    scheduleSave();
    if (prefer.includes('return=representation')) sendJson(res, 200, removed);
    else { res.writeHead(204, { 'Access-Control-Allow-Origin': '*' }); res.end(); }
    return;
  }

  sendJson(res, 405, { message: 'Method Not Allowed' });
}

/* ------------------------------------------------------------------ */
/* Storage 兼容接口                                                    */
/* ------------------------------------------------------------------ */

function safeBucketPath(bucket, key) {
  const base = path.resolve(UPLOADS_DIR, bucket.replace(/[^a-zA-Z0-9_-]/g, '_'));
  const target = path.resolve(base, key.replace(/\\/g, '/'));
  if (!target.startsWith(base)) return null;
  return target;
}

// 前后端共用的文件校验语义：返回 { code, message } 或 null（通过）。
function validateFileMeta(name, size, mime) {
  const rawName = String(name || '').trim();
  if (!rawName) return { code: 'NO_FILE', message: '未选择文件' };
  if (rawName.length > FILE_RULES.maxFileNameLength) {
    return { code: 'NAME_TOO_LONG', message: `文件名不能超过 ${FILE_RULES.maxFileNameLength} 个字符` };
  }
  if (/[\x00-\x1f<>:"/\\|?*]/.test(rawName) || /(^|\/)\.\.(\/|$)/.test(rawName)) {
    return { code: 'NAME_INVALID', message: '文件名包含非法字符' };
  }
  const ext = path.extname(rawName).slice(1).toLowerCase();
  if (!ext || !FILE_RULES.allowedExtensions.includes(ext)) {
    return { code: 'TYPE_UNSUPPORTED', message: `不支持的文件类型 .${ext || '?'}，允许：${FILE_RULES.allowedExtensions.map(e => '.' + e).join('、')}` };
  }
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return { code: 'EMPTY_FILE', message: '文件内容为空' };
  if (bytes > FILE_RULES.maxBytes) {
    return { code: 'TOO_LARGE', message: `文件超过 ${Math.round(FILE_RULES.maxBytes / 1024 / 1024)} MB 上限` };
  }
  void mime; // MIME 由浏览器提供且可伪造，以扩展名为准，避免误伤合法文件
  return null;
}

function parseMultipart(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  if (!match) return null;
  const boundary = Buffer.from('--' + (match[1] || match[2]).trim());
  let start = buffer.indexOf(boundary);
  while (start >= 0) {
    const headerStart = start + boundary.length + 2;
    const headerEnd = buffer.indexOf('\r\n\r\n', headerStart);
    if (headerEnd < 0) return null;
    const headerText = buffer.subarray(headerStart, headerEnd).toString('utf8');
    const next = buffer.indexOf(boundary, headerEnd + 4);
    const dataEnd = next >= 0 ? next - 2 : buffer.length;
    const nameMatch = /name="([^"]+)"/.exec(headerText);
    const fileMatch = /filename="([^"]+)"/.exec(headerText);
    if (fileMatch) {
      const typeMatch = /content-type:\s*([^\r\n]+)/i.exec(headerText);
      return {
        data: buffer.subarray(headerEnd + 4, dataEnd),
        filename: fileMatch[1],
        contentType: typeMatch ? typeMatch[1].trim() : '',
        field: nameMatch ? nameMatch[1] : 'file',
      };
    }
    start = next;
  }
  return null;
}

async function handleStorage(req, res, url) {
  const p = url.pathname;
  const publicMatch = /^\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/.exec(p);
  if (publicMatch) {
    const file = safeBucketPath(decodeURIComponent(publicMatch[1]), decodeURIComponent(publicMatch[2]));
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      sendJson(res, 404, { message: '文件不存在' }); return;
    }
    serveFile(req, res, file); return;
  }
  const uploadMatch = /^\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(p);
  if (uploadMatch) {
    const bucket = decodeURIComponent(uploadMatch[1]);
    const key = decodeURIComponent(uploadMatch[2]);
    const file = safeBucketPath(bucket, key);
    if (!file) { sendJson(res, 400, { message: '非法路径' }); return; }
    if (req.method === 'GET') {
      if (!fs.existsSync(file)) { sendJson(res, 404, { message: '文件不存在' }); return; }
      serveFile(req, res, file); return;
    }
    if (req.method === 'POST' || req.method === 'PUT') {
      const ct = String(req.headers['content-type'] || '');
      const claimed = Number(req.headers['content-length'] || 0);
      if (bucket === 'files' && claimed > FILE_RULES.maxBytes + 1024 * 1024) {
        sendJson(res, 413, { code: 'TOO_LARGE', message: `文件超过 ${Math.round(FILE_RULES.maxBytes / 1024 / 1024)} MB 上限` }); return;
      }
      const raw = await readBody(req);
      let data = raw;
      let uploadName = path.basename(key.replace(/\\/g, '/'));
      let uploadMime = ct;
      if (ct.startsWith('multipart/form-data')) {
        const parsed = parseMultipart(raw, ct);
        if (!parsed) { sendJson(res, 400, { message: 'multipart 解析失败' }); return; }
        data = parsed.data;
        uploadName = parsed.filename || uploadName;
        uploadMime = parsed.contentType || uploadMime;
      }
      if (bucket === 'files') {
        const bad = validateFileMeta(uploadName, data.length, uploadMime);
        if (bad) { sendJson(res, 400, bad); return; }
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
      sendJson(res, 200, { Key: `${bucket}/${key}`, size: data.length });
      return;
    }
    if (req.method === 'DELETE') {
      if (fs.existsSync(file)) fs.unlinkSync(file);
      sendJson(res, 200, { message: 'ok' });
      return;
    }
  }
  sendJson(res, 404, { message: 'Storage 接口不存在' });
}

function handleFunctions(req, res, url) {
  const name = url.pathname.replace(/^\/functions\/v1\//, '').split('/')[0];
  if (name === 'process-scheduled-messages') {
    const t = nowISO();
    const pending = db.messages.filter(m =>
      m.status === 'pending' && m.scheduled_at && new Date(m.scheduled_at).getTime() <= Date.now() && !m.deleted_at
    );
    const ids = pending.map(m => m.id);
    for (const m of pending) {
      const old = clone(m);
      m.status = 'sent'; m.sent_at = t;
      broadcastChange('messages', 'UPDATE', m, old);
    }
    if (pending.length) scheduleSave();
    sendJson(res, 200, { promoted: ids.length, ids });
    return;
  }
  if (name === 'process-scheduled-homework') {
    const t = nowISO();
    const pending = db.homework.filter(h =>
      h.status === 'pending' && h.scheduled_at && new Date(h.scheduled_at).getTime() <= Date.now()
    );
    const ids = pending.map(h => h.id);
    for (const h of pending) {
      const old = clone(h);
      h.status = 'sent'; h.sent_at = t;
      broadcastChange('homework', 'UPDATE', h, old);
    }
    if (pending.length) scheduleSave();
    sendJson(res, 200, { promoted: ids.length, ids });
    return;
  }
  sendJson(res, 404, { message: '函数不存在：' + name });
}

/* ------------------------------------------------------------------ */
/* 授权状态：读取本机 license.json 并验签，供后台只读授权状态页展示      */
/* ------------------------------------------------------------------ */

/**
 * 计算本机授权状态。返回结构稳定，前端据此渲染四态。
 * state: valid | expiring | expired | invalid | machine_mismatch | missing
 */
function getLicenseStatus() {
  const empty = {
    state: 'missing',
    schoolName: '', schoolCode: '', licenseId: '', machineId: '', localMachineId: '',
    issuedAt: '', expiresAt: '', daysLeft: null, scope: '', version: 1,
    machineMatch: false, reason: '未找到授权文件',
  };
  if (!licenseVerify) {
    return { ...empty, state: 'invalid', reason: '服务端缺少验签模块 license-verify.cjs' };
  }
  let localMachineId = '';
  try { localMachineId = licenseVerify.collectMachineFingerprint().code; } catch (_) { /* ignore */ }

  if (!fs.existsSync(LICENSE_FILE)) {
    return { ...empty, localMachineId, reason: '未在 server/data/license.json 找到授权文件' };
  }
  let raw;
  try { raw = fs.readFileSync(LICENSE_FILE, 'utf8'); } catch (e) {
    return { ...empty, localMachineId, state: 'invalid', reason: '授权文件读取失败：' + e.message };
  }
  if (!fs.existsSync(LICENSE_PUBKEY_FILE)) {
    return { ...empty, localMachineId, state: 'invalid', reason: '服务端缺少公钥 license-public.pem' };
  }
  let publicKey;
  try { publicKey = fs.readFileSync(LICENSE_PUBKEY_FILE, 'utf8'); } catch (e) {
    return { ...empty, localMachineId, state: 'invalid', reason: '公钥读取失败：' + e.message };
  }

  // 先验签（不带机器码参数，避免机器不符时拿不到 payload 用于展示）
  const verified = licenseVerify.verifyLicense(raw, publicKey, {});
  let payload = verified.payload || {};
  if (!Object.keys(payload).length) {
    // 签名失败时尽力解出 payload，仅用于展示，不代表授权有效
    try {
      const lic = licenseVerify.parseLicense(raw);
      payload = JSON.parse(licenseVerify.unb64url(lic.payload).toString('utf8'));
    } catch (_) { /* 保持空对象 */ }
  }
  const base = {
    schoolName: String(payload.schoolName || ''),
    schoolCode: String(payload.schoolCode || ''),
    licenseId: String(payload.licenseId || ''),
    machineId: String(payload.machineId || ''),
    localMachineId,
    issuedAt: String(payload.issuedAt || ''),
    expiresAt: String(payload.expiresAt || ''),
    daysLeft: typeof verified.daysLeft === 'number' ? verified.daysLeft : null,
    scope: payload.schoolName ? `本校全部教室、教师与消息/文件/作业功能（一校一码，绑定本机）` : '',
    version: payload.v || 1,
    machineMatch: !!(payload.machineId && localMachineId &&
      licenseVerify.normalizeMachine(payload.machineId) === licenseVerify.normalizeMachine(localMachineId)),
  };

  if (!verified.ok) {
    const reason = String(verified.reason || '授权校验失败');
    let state = 'invalid';
    if (reason.indexOf('机器') >= 0 || reason.indexOf('不匹配') >= 0) state = 'machine_mismatch';
    if (reason.indexOf('过期') >= 0) state = 'expired';
    return { ...empty, ...base, state, reason };
  }

  // 签名与有效期都通过，再单独判定机器码是否匹配本机（仅提示，不阻断）
  if (!base.machineMatch && base.machineId) {
    return { ...empty, ...base, state: 'machine_mismatch',
      reason: '许可证绑定的是另一台服务器；本机可能无法通过授权校验，请联系授权方重新签发' };
  }
  const state = (typeof verified.daysLeft === 'number' && verified.daysLeft <= 30) ? 'expiring' : 'valid';
  return { ...empty, ...base, state, reason: state === 'expiring' ? '授权即将到期，请及时续期' : '授权有效' };
}

function handleLicenseStatus(req, res) {
  // 附带执行档位（ok / grace / blocked），供后台授权横幅与管理端自检展示
  sendJson(res, 200, Object.assign({}, getLicenseStatus(), { enforcement: guard.enforcement() }));
}

// 累计业务统计：返回只增不减的累计量 + 当前存量 + 已删除量
function handleStatsCounters(req, res) {
  const fileTotal = Number(db.stats_counters[COUNTER_KEYS.file]) || 0;
  const hwTotal = Number(db.stats_counters[COUNTER_KEYS.homework]) || 0;
  const fileActive = (Array.isArray(db.file_transfers) ? db.file_transfers : []).length;
  const hwActive = (Array.isArray(db.homework) ? db.homework : []).length;
  sendJson(res, 200, {
    fileSend: { total: fileTotal, active: fileActive, deleted: Math.max(0, fileTotal - fileActive) },
    homeworkAssign: { total: hwTotal, active: hwActive, deleted: Math.max(0, hwTotal - hwActive) },
  });
}

/* ── 读书声隐私接口（Q2 P4：status / export / delete）───────────────── */
// principal 从请求头注入：本地版无服务端会话，采用可配置为-off的宽松鉴权，
// 但导出/删除仍强制 role + 作用域过滤 + 二次确认 + 审计，避免匿名裸删。
function decodedHeader(req, name, fallback) {
  const raw = String(req.headers[name] || fallback || '');
  try { return decodeURIComponent(raw); } catch (_) { return raw; }
}
function readingPrincipal(req, url) {
  const q = url.searchParams;
  return {
    id: decodedHeader(req, 'x-reading-user', q.get('userId') || ''),
    role: decodedHeader(req, 'x-reading-role', q.get('role') || ''),
    managed_grade: decodedHeader(req, 'x-reading-grade', q.get('grade') || ''),
    classroom_ids: decodedHeader(req, 'x-reading-classes', q.get('classes') || '')
      .split(',').map(s => s.trim()).filter(Boolean),
    school_id: decodedHeader(req, 'x-reading-school', q.get('schoolId') || ''),
  };
}

async function handleReadingApi(req, res, url) {
  if (!readingOn()) { sendJson(res, 404, { message: '读书声功能未启用' }); return; }
  const action = url.pathname.replace(/^\/api\/reading\//, '');
  const principal = readingPrincipal(req, url);

  // effective：一体机按年级取当前生效规则与读书时段状态
  if (action === 'effective' && req.method === 'GET') {
    const grade = String(url.searchParams.get('grade') || principal.managed_grade || '');
    const schoolId = String(url.searchParams.get('schoolId') || principal.school_id || '');
    sendJson(res, 200, readingSchedule(grade, schoolId)); return;
  }
  // rankings：本年级各班日/周/月排行（仅聚合指标）
  if (action === 'rankings' && req.method === 'GET') {
    const grade = String(url.searchParams.get('grade') || principal.managed_grade || '');
    const grain = String(url.searchParams.get('grain') || 'day');
    if (['day', 'week', 'month'].indexOf(grain) === -1) { sendJson(res, 400, { message: 'grain 仅支持 day / week / month' }); return; }
    if (principal.role === 'grade_leader' && grade && String(principal.managed_grade || '') !== grade) {
      sendJson(res, 403, { message: '只能查看本年级排行' }); return;
    }
    sendJson(res, 200, readingRankings(grade, grain)); return;
  }
  // status：可公开，供一体机角标/告示使用
  if (action === 'privacy-status' && req.method === 'GET') {
    sendJson(res, 200, privacy.api.getStatus(privacy.cfg)); return;
  }
  // export：鉴权 + 作用域过滤 + 审计
  if (action === 'export' && req.method === 'GET') {
    const result = privacy.api.exportData(db, principal, { table: url.searchParams.get('table') || 'reading_events' }, privacy.cfg, db.privacy_audit || (db.privacy_audit = []));
    scheduleSave();
    sendJson(res, result.status, result.body); return;
  }
  // delete：鉴权 + 二次确认 + 审计
  if (action === 'delete' && req.method === 'POST') {
    const raw = await readBody(req);
    let body = {};
    try { body = raw.length ? JSON.parse(raw.toString('utf8')) : {}; }
    catch (e) { sendJson(res, 400, { message: 'JSON 解析失败' }); return; }
    const result = privacy.api.deleteData(db, principal, body, privacy.cfg, db.privacy_audit || (db.privacy_audit = []));
    scheduleSave();
    sendJson(res, result.status, result.body); return;
  }
  sendJson(res, 405, { message: 'Method Not Allowed' });
}

/* ------------------------------------------------------------------ */
/* 静态网站                                                            */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.zip': 'application/zip', '.exe': 'application/octet-stream',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.pdf': 'application/pdf',
};

function serveFile(req, res, file) {
  const ext = path.extname(file).toLowerCase();
  const stat = fs.statSync(file);
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
    'Accept-Ranges': 'bytes',
    'Content-Length': stat.size,
  };
  // 支持 Range 断点续传（大安装包下载更稳）
  const range = String((req && req.headers && req.headers.range) || '');
  const m = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (m) {
    let start = m[1] ? parseInt(m[1], 10) : 0;
    let end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
    if (!Number.isFinite(start) || start < 0) start = 0;
    if (!Number.isFinite(end) || end >= stat.size) end = stat.size - 1;
    if (start > end) { res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size }); res.end(); return; }
    res.writeHead(206, {
      ...headers,
      'Content-Range': 'bytes ' + start + '-' + end + '/' + stat.size,
      'Content-Length': end - start + 1,
    });
    fs.createReadStream(file, { start, end }).pipe(res);
    return;
  }
  if (req && req.method === 'HEAD') { res.writeHead(200, headers); res.end(); return; }
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}

// 客户端安装包目录（与部署包同级）中的最新 exe，作为默认下载地址
// 固定英文别名，避免中文文件名在 URL / 浏览器下载时的编码问题
function localClientPackage(alias) {
  const pkgDir = path.resolve(ROOT, '..', '客户端安装包');
  const candidates = alias === 'portable'
    ? ['教师喊话系统客户端 1.0.0.exe']
    : ['教师喊话系统客户端 Setup 1.0.0.exe', '教师喊话系统客户端 1.0.0.exe'];
  for (const name of candidates) {
    const f = path.join(pkgDir, name);
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  }
  return null;
}

function handleStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/' || p === '') p = '/index.html';
  // 下载目录：/downloads/xxx.exe
  if (p.startsWith('/downloads/')) {
    const dlName = p.slice('/downloads/'.length);
    // 固定别名：始终指向"客户端安装包"目录里的最新版，无需管理员手动上传
    if (dlName === 'client-setup.exe' || dlName === 'client-portable.exe') {
      const local = localClientPackage(dlName === 'client-setup.exe' ? 'setup' : 'portable');
      if (local) { serveFile(req, res, local); return; }
    }
    const file = safeBucketPath('downloads', dlName);
    if (file && fs.existsSync(file) && fs.statSync(file).isFile()) { serveFile(req, res, file); return; }
  }
  const target = path.resolve(WEB_DIR, '.' + p);
  if (!target.startsWith(path.resolve(WEB_DIR))) { sendJson(res, 403, { message: '禁止访问' }); return; }
  if (fs.existsSync(target) && fs.statSync(target).isFile()) { serveFile(req, res, target); return; }
  // SPA 回退
  const index = path.join(WEB_DIR, 'index.html');
  if (fs.existsSync(index) && !path.extname(p)) { serveFile(req, res, index); return; }
  sendJson(res, 404, { message: '文件不存在：' + p });
}

/* ------------------------------------------------------------------ */
/* 主服务                                                              */
/* ------------------------------------------------------------------ */

function localIPs() {
  const out = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const item of ifaces[name] || []) {
      if (item.family === 'IPv4' && !item.internal) out.push(item.address);
    }
  }
  return out;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (req.method === 'OPTIONS') { sendJson(res, 204, undefined); return; }
  try {
    // 授权守卫：宽限期内仅提示；到期后只拒绝「新增内容」类写操作
    const g = guard.check(req, url);
    if (!g.ok) { sendJson(res, g.status, g.body); return; }
    if (url.pathname === '/config.js') {
      // 按访问者实际使用的协议 + 主机 + 端口下发地址：
      // 端口转发 / 反向代理（外网固定 IP:端口 → 内网 8080）时，端口必须沿用 Host 里的值，
      // 不能固定拼 :PORT，否则前端会去请求外网 IP 的 8080 端口，拿不到数据导致登录报账号错误。
      const firstVal = v => String(v || '').split(',')[0].trim();
      const hostHeader = firstVal(req.headers['x-forwarded-host'] || req.headers.host) || `localhost:${PORT}`;
      const proto = firstVal(req.headers['x-forwarded-proto']) || ((req.socket && req.socket.encrypted) ? 'https' : 'http');
      const base = `${proto}://${hostHeader}`;
      const js = `window.__LOCAL_CONFIG__=${JSON.stringify({ supabaseUrl: base, supabaseAnonKey: ANON_KEY, serverUrl: base, fileRules: FILE_RULES })};\n`;
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(js); return;
    }
    if (url.pathname === '/health') {
      sendJson(res, 200, {
        ok: true, name: '教师喊话系统局域网服务端', port: PORT,
        license: guard.enforcement().mode,
        lanUrls: localIPs().map(ip => `http://${ip}:${PORT}`),
        tables: Object.fromEntries(TABLES.map(t => [t, db[t].length])),
      }); return;
    }
    if (url.pathname === '/api/license/status') { handleLicenseStatus(req, res); return; }
    if (url.pathname === '/api/stats/counters') { handleStatsCounters(req, res); return; }
    if (url.pathname.startsWith('/api/reading/')) { await handleReadingApi(req, res, url); return; }
    if (url.pathname.startsWith('/rest/v1/')) { await handleRest(req, res, url); return; }
    if (url.pathname.startsWith('/storage/v1/')) { await handleStorage(req, res, url); return; }
    if (url.pathname.startsWith('/functions/v1/')) { handleFunctions(req, res, url); return; }
    if (url.pathname.startsWith('/auth/v1/')) { sendJson(res, 401, { message: '本地版使用应用内置账号体系' }); return; }
    handleStatic(req, res, url);
  } catch (e) {
    console.error('[错误] ' + req.method + ' ' + url.pathname + ' → ' + e.stack);
    sendJson(res, 500, { message: e.message || '服务器内部错误' });
  }
});

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', 'http://localhost');
  const isPhoenix = url.pathname === '/realtime/v1/websocket' || url.pathname === '/socket';
  const isSimple = url.pathname === '/lan-ws';
  if (!isPhoenix && !isSimple) { socket.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    'Sec-WebSocket-Accept: ' + wsAccept(key),
    '', '',
  ].join('\r\n'));
  const peer = createWsPeer(socket);
  peer.simple = isSimple;
  peer.vsn = url.searchParams.get('vsn') || '2.0.0';
  wsClients.add(peer);
  if (head && head.length) socket.emit('data', head);
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  ============================================================');
  console.log('   教师喊话系统 · 局域网服务端');
  console.log('   Teacher Broadcast System (TBS) · LAN Server');
  console.log('  ============================================================');
  console.log('   本机访问：http://localhost:' + PORT);
  for (const ip of localIPs()) console.log('   局域网：  http://' + ip + ':' + PORT);
  console.log('   初始管理员：' + cfg.admin.username + ' / ' + cfg.admin.password);
  console.log('   数据存储：' + DB_FILE);
  console.log('   按 Ctrl+C 停止（数据会自动保存）');
  console.log('  ============================================================');
  console.log('');
});

// 定时回收超过 90 秒未心跳的教室在线状态（每 30 秒一次）
setInterval(() => {
  const cutoff = new Date(Date.now() - 90000).toISOString();
  let changed = false;
  for (const c of db.classrooms) {
    if (c.is_online && (!c.last_heartbeat || c.last_heartbeat < cutoff)) {
      const old = clone(c);
      c.is_online = false;
      broadcastChange('classrooms', 'UPDATE', c, old);
      changed = true;
    }
  }
  if (changed) scheduleSave();
}, 30000).unref();

// 读书声：明细保留期清理（P3 已确认 365 天），按配置的 clean_interval_minutes 周期执行。
if (readingOn()) {
  let lastReadingPurge = 0;
  setInterval(() => {
    try {
      if (!privacy.retention.isDue(lastReadingPurge, privacy.cfg.retention, Date.now())) return;
      const result = privacy.retention.purge(db, privacy.cfg.retention, Date.now());
      lastReadingPurge = Date.now();
      if (result.deleted_events > 0 || result.deleted_daily > 0) {
        console.log('[读书声] 保留期清理：删除明细 ' + result.deleted_events + ' 条，聚合 ' + result.deleted_daily + ' 条');
        scheduleSave();
      }
    } catch (e) { console.error('[读书声] 清理异常：' + e.message); }
  }, 60 * 1000).unref();
}

// 定时作业调度：每 15 秒扫描到期的 pending 作业，升级为 sent 并实时广播。
// 服务端为常驻进程，即使没有网页端打开也能保证定时作业到点自动发送。
function runScheduledHomework() {
  const t = nowISO();
  const pending = db.homework.filter(h =>
    h.status === 'pending' && h.scheduled_at && new Date(h.scheduled_at).getTime() <= Date.now()
  );
  if (!pending.length) return;
  for (const h of pending) {
    const old = clone(h);
    h.status = 'sent'; h.sent_at = t;
    broadcastChange('homework', 'UPDATE', h, old);
  }
  scheduleSave();
}
setInterval(runScheduledHomework, 15000).unref();
