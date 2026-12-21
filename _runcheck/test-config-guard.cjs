'use strict';
/* 验证客户端 main.js 中真实的配置读写函数：原子写、有效备份、损坏自动恢复。
   用 vm 直接执行源码里的函数文本，避免"测试代码与实现不一致"。 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');

const SRC = 'F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/src/main.js';
const text = fs.readFileSync(SRC, 'utf8');
const start = text.indexOf('/** 绑定状态变更');
const end = text.indexOf('function normalizeBase');
if (start < 0 || end < 0 || end <= start) { console.log('FAIL 未在源码中定位到配置函数'); process.exit(1); }
const code = text.slice(start, end);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tbs-cfg-'));
const CONFIG_PATH = path.join(dir, 'config.json');
const CONFIG_BACKUP = path.join(dir, 'config.backup.json');
const BINDING_LOG = path.join(dir, 'binding.log');
const sandbox = {
  fs, path, console, Date, JSON, String, Object, Array, Number, Error,
  CONFIG_PATH, CONFIG_BACKUP, BINDING_LOG, config: null,
};
vm.createContext(sandbox);
vm.runInContext(code + '\nthis.loadConfig=loadConfig;this.saveConfig=saveConfig;this.bindingEvent=bindingEvent;', sandbox);

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  OK   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}

// 场景 1：首次绑定 -> 主配置与备份都有效，日志留痕
sandbox.config = sandbox.loadConfig();
sandbox.saveConfig({ serverUrl: 'http://192.168.1.10:8080', token: 'abcd1234efgh', classroomId: 'r1', classroomName: '1111' });
const main1 = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
check('绑定写入后主配置有效', main1.serverUrl === 'http://192.168.1.10:8080' && main1.classroomId === 'r1');
check('自动生成有效备份', fs.existsSync(CONFIG_BACKUP) && JSON.parse(fs.readFileSync(CONFIG_BACKUP, 'utf8')).token === 'abcd1234efgh');
check('无残留 .tmp 文件', !fs.existsSync(CONFIG_PATH + '.tmp'));

// 场景 2：普通配置写入（模拟收到文件）不会破坏绑定
sandbox.saveConfig({ receivedFiles: [{ id: 'f1', name: 'a.docx' }] });
check('普通写入后绑定仍在', JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')).token === 'abcd1234efgh');

// 场景 3：模拟"解绑"写空配置，备份不能被覆盖
sandbox.saveConfig({ serverUrl: '', token: '', classroomId: '', classroomName: '' });
check('解绑后主配置为空', !JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')).serverUrl);
check('解绑后备份仍保留绑定', JSON.parse(fs.readFileSync(CONFIG_BACKUP, 'utf8')).classroomId === 'r1');

// 场景 4：主配置文件损坏（半截 JSON）-> 自动从备份恢复 + 保留现场副本
fs.writeFileSync(CONFIG_PATH, '{"serverUrl":"http://x", "token":', 'utf8');
sandbox.config = sandbox.loadConfig();
const corrupt = fs.readdirSync(dir).filter(f => f.includes('.corrupt-'));
check('损坏后自动恢复绑定', sandbox.config.serverUrl === 'http://192.168.1.10:8080' && sandbox.config.classroomId === 'r1');
check('保留损坏现场副本', corrupt.length === 1);
check('损坏后主配置已修复为合法 JSON', (() => { try { return !!JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')).token; } catch (_) { return false; } })());
const log = fs.readFileSync(BINDING_LOG, 'utf8');
check('日志记录了损坏与恢复', log.includes('load-config-failed') && log.includes('load-config-restored-from-backup'));

// 场景 5：备份也损坏时安全降级为空配置，不抛异常
fs.writeFileSync(CONFIG_PATH, 'BROKEN', 'utf8');
fs.writeFileSync(CONFIG_BACKUP, 'BROKEN', 'utf8');
let threw = false;
try { sandbox.config = sandbox.loadConfig(); } catch (_) { threw = true; }
check('双份损坏时不崩溃', !threw && !sandbox.config.serverUrl);

console.log('\n结果: 通过 ' + pass + ' / 失败 ' + fail + '  临时目录: ' + dir);
process.exit(fail ? 1 : 0);
