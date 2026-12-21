'use strict';
// 拷贝自检：把本文件拷到另一台电脑的「教师喊话系统-局域网版」同级任意位置，
// 运行： node copy-selfcheck.cjs [部署根目录] [http://IP:8080]
// 用于定位「拷贝到别的电脑后页面加载出错 / SyntaxError: Unexpected token '{'」。
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var http = require('http');

var ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '教师喊话系统-局域网版'));
var BASE = process.argv[3] || 'http://localhost:8080';
var WEB = path.join(ROOT, 'web');
var ASSETS = path.join(WEB, 'assets');
var problems = [];

function md5(f) { return crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex'); }
function ok(label, extra) { console.log('  [OK]   ' + label + (extra ? '  ' + extra : '')); }
function bad(label, extra) { problems.push(label); console.log('  [FAIL] ' + label + (extra ? '  ' + extra : '')); }
function exists(f) { try { return fs.existsSync(f) && fs.statSync(f).isFile(); } catch (e) { return false; } }

console.log('部署根目录：' + ROOT);
console.log('服务端地址：' + BASE);
console.log('--- 1. 文件完整性 ---');
var must = ['server/server.cjs', 'server/config.json', 'server/license-public.pem',
  'server/privacy/privacy-middleware.cjs', 'server/privacy/privacy-config.json',
  'server/license-guard.cjs',
  'runtime/node.exe', '启动服务端.bat',
  'web/index.html', 'web/favicon.png'];
must.forEach(function (rel) {
  var f = path.join(ROOT, rel);
  exists(f) ? ok(rel) : bad(rel + ' 缺失（拷贝不完整？）');
});

var files = [];
try { files = fs.readdirSync(ASSETS).sort(); } catch (e) { bad('web/assets 目录不可读：' + e.message); }
var total = 0;
files.forEach(function (f) { try { total += fs.statSync(path.join(ASSETS, f)).size; } catch (e) {} });
console.log('  web/assets 文件数：' + files.length + '（基线 99）  总字节：' + total + '（基线 1582565）');
if (files.length !== 99) bad('assets 文件数与基线不一致 → 拷贝遗漏/多出文件');
else ok('assets 文件数与基线一致');

var BASE_MD5 = {
  'web/index.html': '2d13898b733b81bf71a4863735de756f',
  'web/assets/LoginPage-Dz_rRU4A.js': '9cabca33094fcfa16aaa2c3257200133',
  'web/assets/index-BodEkIJJ.js': '049bafbe719e29c6c0aefe2688240d14',
  'web/assets/rolldown-runtime-BLXQ4ufn.js': '540ea3ba0a7db81f99935abff2cb1a5f',
  'web/assets/index-CTesOuOT.css': '4628d3c38656bfd64dcb3f032a9e1381',
  'server/server.cjs': '8dfd27bd5f308efe145cc8aea96e74da',
  'server/license-guard.cjs': '74287e711229fad8bbe07454e6202284'
};
Object.keys(BASE_MD5).forEach(function (rel) {
  var f = path.join(ROOT, rel);
  if (!exists(f)) { bad(rel + ' 缺失'); return; }
  var m = md5(f);
  m === BASE_MD5[rel] ? ok(rel + ' 内容一致') : bad(rel + ' 内容不一致（版本不是同一套）', '本机=' + m);
});

var html = exists(path.join(WEB, 'index.html')) ? fs.readFileSync(path.join(WEB, 'index.html'), 'utf8') : '';
var refs = [];
html.replace(/\/assets\/([A-Za-z0-9_.-]+)/g, function (_, n) { if (refs.indexOf(n) < 0) refs.push(n); return _; });
refs.forEach(function (r) { exists(path.join(ASSETS, r)) ? ok('index.html 引用 ' + r) : bad('index.html 引用 ' + r + ' 不存在'); });
html.indexOf('__WB_BROWSER_OK__') >= 0
  ? ok('index.html 含浏览器内核自检脚本（旧浏览器会显示可读提示）')
  : bad('index.html 缺少浏览器内核自检脚本（旧版 web 目录？）');
html.indexOf('wb-license-banner') >= 0
  ? ok('index.html 含授权宽限期/阻断横幅脚本')
  : bad('index.html 缺少授权横幅脚本（旧版 web 目录？）');
(html.indexOf('.tbs-login{') >= 0 && html.indexOf('tbs-mark.lg') >= 0)
  ? ok('index.html 含 TBS 登录台视觉样式与角标')
  : bad('index.html 缺少登录台样式（旧版 web 目录？）');
var loginChunk = exists(path.join(ASSETS, 'LoginPage-Dz_rRU4A.js'))
  ? fs.readFileSync(path.join(ASSETS, 'LoginPage-Dz_rRU4A.js'), 'utf8') : '';
(loginChunk.indexOf('TEACHER BROADCAST SYSTEM') >= 0 && loginChunk.indexOf('Teacher Paging System') < 0)
  ? ok('登录页英文名为 TEACHER BROADCAST SYSTEM')
  : bad('登录页英文名不是新版（旧版 chunk？）');
var graceFile = path.join(ROOT, 'server/data/license-grace.json');
if (exists(graceFile)) {
  var g = JSON.parse(fs.readFileSync(graceFile, 'utf8'));
  console.log('  [INFO] 存在宽限期记录，自 ' + g.since + ' 起算 30 天；到期后仅限制新增内容类写操作。');
}

console.log('--- 2. 服务端响应 ---');
function head(p, headers) {
  return new Promise(function (resolve) {
    var u;
    try { u = new URL(BASE.replace(/\/$/, '') + p); } catch (e) { resolve({ err: '地址非法' }); return; }
    var opt = { hostname: u.hostname, port: u.port || 80, path: u.pathname, timeout: 5000 };
    if (headers) opt.headers = headers;
    var req = http.get(opt, function (res) {
      var n = 0, body = '';
      res.on('data', function (c) { n += c.length; if (body.length < 4096) body += c.toString('utf8'); });
      res.on('end', function () { resolve({ status: res.statusCode, type: res.headers['content-type'] || '', size: n, body: body }); });
    });
    req.on('timeout', function () { req.destroy(); resolve({ err: '超时' }); });
    req.on('error', function (e) { resolve({ err: e.message }); });
  });
}
var checks = [
  ['/health', function (r) { return r.status === 200 && /json/.test(r.type) && r.body.indexOf('"license"') >= 0; }],
  ['/api/license/status', function (r) { return r.status === 200 && /json/.test(r.type) && r.body.indexOf('"enforcement"') >= 0; }],
  ['/config.js', function (r) {
    var b = new URL(BASE), expect = b.protocol + '//' + b.host;
    return r.status === 200 && /javascript/.test(r.type)
      && r.body.indexOf(JSON.stringify(expect)) >= 0;
  }],
  ['/teacher/send', function (r) { return r.status === 200 && /html/.test(r.type); }],
  ['/assets/index-BodEkIJJ.js', function (r) { return r.status === 200 && /javascript/.test(r.type) && r.size > 10000; }],
  ['/assets/index-CTesOuOT.css', function (r) { return r.status === 200 && /css/.test(r.type); }],
  ['/assets/LoginPage-Dz_rRU4A.js', function (r) {
    return r.status === 200 && /javascript/.test(r.type) && r.body.indexOf('TEACHER BROADCAST SYSTEM') >= 0;
  }]
];
(async function () {
  for (var i = 0; i < checks.length; i++) {
    var p = checks[i][0], judge = checks[i][1];
    var r = await head(p);
    if (r.err) bad(p + ' → ' + r.err);
    else if (judge(r)) ok(p, 'status=' + r.status + ' type=' + r.type + ' size=' + r.size);
    else bad(p + ' 响应异常', 'status=' + r.status + ' type=' + r.type + ' size=' + r.size);
  }
  // 全量检查懒加载 chunk（99 个），只打印异常项
  var chunks = files.filter(function (f) { return /\.js$/.test(f); });
  var chunkBad = 0;
  for (var j = 0; j < chunks.length; j++) {
    var r2 = await head('/assets/' + chunks[j]);
    if (!(r2.status === 200 && /javascript/.test(r2.type))) { chunkBad++; bad('chunk ' + chunks[j] + ' 响应异常', JSON.stringify({ status: r2.status, type: r2.type, err: r2.err })); }
  }
  chunkBad ? bad('共 ' + chunkBad + ' 个 chunk 无法正确加载') : ok('全部 ' + chunks.length + ' 个 chunk 均返回 200 / javascript');
  // 端口转发/反向代理场景：外网通过非 8080 端口访问时，/config.js 必须原样沿用 Host 里的主机+端口
  var rp = await head('/config.js', { Host: '203.0.113.9:18080' });
  (rp.status === 200 && rp.body && rp.body.indexOf('http://203.0.113.9:18080') >= 0)
    ? ok('/config.js 按外网端口映射下发地址（Host=203.0.113.9:18080）')
    : bad('/config.js 端口映射适配失败（服务端 server.cjs 为旧版？）', 'status=' + rp.status + ' body=' + String(rp.body || '').slice(0, 120));
  console.log('--- 结果 ---');
  console.log(problems.length ? '发现 ' + problems.length + ' 处异常：\n  - ' + problems.join('\n  - ') : '全部通过：文件与服务端一致，问题更可能出在「那台电脑的浏览器版本」');
})();
