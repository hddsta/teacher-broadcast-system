'use strict';
/**
 * TBS 数据保险箱（零第三方依赖）
 *
 * 作用：正式部署后每次更新程序前，完整备份 server/data（db.json + license.json
 *       + license-grace.json + uploads 附件），更新后可核对各表条数是否减少，
 *       出问题时一键还原到更新前状态。
 *
 * 用法：
 *   node backup-tool.cjs backup              更新前备份
 *   node backup-tool.cjs list                查看所有备份
 *   node backup-tool.cjs verify              更新后核对（默认对比最新备份）
 *   node backup-tool.cjs verify <备份名>      对比指定备份
 *   node backup-tool.cjs restore <备份名> --yes   还原（会先另存当前数据）
 *   node backup-tool.cjs restore latest --yes
 *
 * 重要：备份/还原前请先关闭服务端窗口，避免内存数据尚未落盘。
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const DATA = path.join(ROOT, 'server', 'data');
const BACKUP_ROOT = path.join(ROOT, '数据备份');
const DB_FILE = path.join(DATA, 'db.json');

function stamp(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-'
    + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}
function md5(file) {
  try { return crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex'); }
  catch (_) { return null; }
}
function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) walk(full, base, out);
    else out.push({ rel: path.relative(base, full), bytes: st.size });
  }
  return out;
}
function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    const s = path.join(src, name), d = path.join(dst, name);
    const st = fs.statSync(s);
    if (st.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}
function dbTables() {
  try {
    const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const out = {};
    for (const k of Object.keys(db)) out[k] = Array.isArray(db[k]) ? db[k].length : null;
    return out;
  } catch (e) { return { __error: e.message }; }
}
function codeFingerprint() {
  const files = ['server/server.cjs', 'server/license-guard.cjs', 'server/license-verify.cjs',
    'server/config.json', 'web/index.html', 'start-server.bat'];
  const out = {};
  for (const f of files) out[f] = md5(path.join(ROOT, f));
  return out;
}
function listBackups() {
  if (!fs.existsSync(BACKUP_ROOT)) return [];
  return fs.readdirSync(BACKUP_ROOT)
    .filter(n => fs.statSync(path.join(BACKUP_ROOT, n)).isDirectory())
    .filter(n => fs.existsSync(path.join(BACKUP_ROOT, n, 'manifest.json')))
    .sort();
}
function resolveBackup(name) {
  const all = listBackups();
  if (!name || name === 'latest') return all.length ? all[all.length - 1] : null;
  return all.includes(name) ? name : null;
}

function cmdBackup() {
  if (!fs.existsSync(DATA)) { console.error('[错误] 找不到 server/data，请在项目目录内运行本工具。'); process.exit(1); }
  const name = 'backup-' + stamp(new Date());
  const dst = path.join(BACKUP_ROOT, name);
  fs.mkdirSync(BACKUP_ROOT, { recursive: true });
  copyDir(DATA, dst);
  const files = walk(dst);
  const manifest = {
    createdAt: new Date().toISOString(),
    name,
    files: files.length,
    bytes: files.reduce((s, f) => s + f.bytes, 0),
    dbMd5: md5(path.join(dst, 'db.json')),
    tables: dbTables(),
    code: codeFingerprint(),
    note: '更新程序前的数据快照；server/data 为唯一数据目录，更新时请勿覆盖或删除。',
  };
  fs.writeFileSync(path.join(dst, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log('');
  console.log('  备份完成：' + dst);
  console.log('  文件数：' + manifest.files + '，总大小：' + (manifest.bytes / 1024 / 1024).toFixed(2) + ' MB');
  console.log('  db.json MD5：' + manifest.dbMd5);
  console.log('  关键表条数：users=' + manifest.tables.users + '，messages=' + manifest.tables.messages
    + '，homework=' + manifest.tables.homework + '，file_transfers=' + manifest.tables.file_transfers
    + '，reading_events=' + manifest.tables.reading_events);
  console.log('');
  console.log('  下一步：覆盖程序文件（server/*.cjs、web/ 等），不要碰 server/data 与 server/config.json。');
  console.log('  更新完启动服务端后运行「检查数据是否被动过.bat」核对。');
}

function cmdList() {
  const all = listBackups();
  if (!all.length) { console.log('暂无备份。请先运行「更新前备份.bat」。'); return; }
  console.log('备份目录：' + BACKUP_ROOT);
  console.log('');
  for (const n of all) {
    const m = JSON.parse(fs.readFileSync(path.join(BACKUP_ROOT, n, 'manifest.json'), 'utf8'));
    console.log('  ' + n + '   ' + m.files + ' 个文件 / ' + (m.bytes / 1024 / 1024).toFixed(2)
      + ' MB   users=' + m.tables.users + '  messages=' + m.tables.messages);
  }
}

function cmdVerify(name) {
  const n = resolveBackup(name || 'latest');
  if (!n) { console.error('[错误] 找不到备份，请先运行「更新前备份.bat」。'); process.exit(1); }
  const m = JSON.parse(fs.readFileSync(path.join(BACKUP_ROOT, n, 'manifest.json'), 'utf8'));
  const cur = dbTables();
  const lost = [], added = [], changed = [];
  for (const k of Object.keys(m.tables)) {
    const before = m.tables[k], after = cur[k];
    if (typeof before !== 'number' || typeof after !== 'number') continue;
    if (after < before) lost.push(k + '：' + before + ' → ' + after);
    else if (after > before) added.push(k + '：' + before + ' → ' + after);
    else changed.push(k);
  }
  console.log('');
  console.log('  对比备份：' + n + '（' + m.createdAt + '）');
  console.log('  当前 db.json MD5：' + md5(DB_FILE));
  console.log('  备份 db.json MD5：' + m.dbMd5 + '（运行中有新写入则不同，属正常）');
  console.log('');
  console.log('  [数据减少 ' + lost.length + ' 项] —— 出现即为异常，需立即还原');
  lost.forEach(x => console.log('    ! ' + x));
  console.log('  [数据新增 ' + added.length + ' 项] —— 更新后有新业务写入，属正常');
  added.forEach(x => console.log('    + ' + x));
  console.log('  [条数不变 ' + changed.length + ' 项]');
  console.log('');
  if (lost.length) {
    console.log('  结论：检测到数据减少，建议先停服务端，再运行「还原数据.bat」。');
    process.exitCode = 2;
  } else {
    console.log('  结论：原有数据条数均未减少，更新未影响历史数据。');
  }
  // 程序文件指纹变化（用于确认更新确实生效 / 是否被意外覆盖）
  const code = codeFingerprint(), diff = [];
  for (const f of Object.keys(code)) if (m.code[f] && code[f] !== m.code[f]) diff.push(f);
  console.log('  程序文件变化：' + (diff.length ? diff.join('、') : '无'));
}

function cmdRestore(name, yes) {
  const n = resolveBackup(name || 'latest');
  if (!n) { console.error('[错误] 找不到备份。运行「查看备份.bat」确认名称。'); process.exit(1); }
  const src = path.join(BACKUP_ROOT, n);
  if (!yes) {
    console.error('[中止] 还原会覆盖当前 server/data，请先关闭服务端，并显式传入 --yes 确认。');
    process.exit(1);
  }
  // 还原前先把当前数据完整另存，防止误操作导致新数据丢失
  const safety = path.join(BACKUP_ROOT, 'pre-restore-' + stamp(new Date()));
  if (fs.existsSync(DATA)) copyDir(DATA, safety);
  console.log('  已把还原前的当前数据另存：' + safety);
  fs.rmSync(DATA, { recursive: true, force: true });
  copyDir(src, DATA);
  try { fs.unlinkSync(path.join(DATA, 'manifest.json')); } catch (_) {}
  console.log('  已还原：' + n);
  console.log('  现在可以重新启动服务端。');
}

const argv = process.argv.slice(2);
const cmd = argv[0] || 'backup';
if (cmd === 'backup') cmdBackup();
else if (cmd === 'list') cmdList();
else if (cmd === 'verify') cmdVerify(argv[1]);
else if (cmd === 'restore') cmdRestore(argv[1], argv.includes('--yes'));
else { console.error('未知命令：' + cmd); process.exit(1); }
