'use strict';
/* 将 功能文档/教师喊话系统-功能介绍.html 转为 GitHub 可渲染的 README.md */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, '功能文档', '教师喊话系统-功能介绍.html');
const OUT = path.join(ROOT, 'README.md');
const html = fs.readFileSync(SRC, 'utf8');

function inline(s) {
  return String(s || '')
    .replace(/<b>/g, '**').replace(/<\/b>/g, '**')
    .replace(/<code>/g, '`').replace(/<\/code>/g, '`')
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, ' ').trim();
}
function pick(re, s) { const m = re.exec(s); return m ? m[1] : ''; }

const sections = [...html.matchAll(/<section class="group" id="([^"]+)">([\s\S]*?)<\/section>/g)];
const md = [];
md.push('# 教师喊话系统 · 功能介绍');
md.push('');
md.push('**Teacher Broadcast System（TBS）** · 局域网一体机喊话 / 文件下发 / 作业布置 / 读书声激励系统');
md.push('');
md.push('> 本页由 `功能文档/教师喊话系统-功能介绍.html` 转换而来，截图均可直接查看。');
md.push('> 需要完整排版版（侧边导航、搜索、角色配色）时，请下载该 HTML 文件后用浏览器本地打开。');
md.push('');
md.push('## 目录');
md.push('');
for (const [, id, body] of sections) {
  const g = /<div class="ghead">([\s\S]*?)<\/div>/.exec(body);
  const title = g ? inline(pick(/<h2>([^<]+)<\/h2>/, g[1])) : id;
  md.push(`- [${title}](#sec-${id})`);
}
md.push('');

for (const [, id, body] of sections) {
  const g = /<div class="ghead">([\s\S]*?)<\/div>/.exec(body);
  const gInner = g ? g[1] : '';
  const no = inline(pick(/<span class="no">([^<]+)<\/span>/, gInner));
  const title = inline(pick(/<h2>([^<]+)<\/h2>/, gInner));
  const sub = inline(pick(/<p>([^<]+)<\/p>/, gInner));
  md.push(`<a id="sec-${id}"></a>`);
  md.push('');
  md.push(`## ${no ? no + ' · ' : ''}${title}`);
  md.push('');
  if (sub) { md.push(`> ${sub}`); md.push(''); }

  const parts = body.split(/<div class="feature"/).slice(1);
  for (const part of parts) {
    const idx = inline(pick(/<span class="idx">([^<]+)<\/span>/, part));
    const h3 = inline(pick(/<h3>([^<]+)<\/h3>/, part));
    const badge = inline(pick(/<span class="badge [^"]*">([^<]+)<\/span>/, part));
    const route = inline(pick(/<span class="path">([^<]*)<\/span>/, part));
    const desc = inline(pick(/<p class="desc">([\s\S]*?)<\/p>/, part));
    const tips = [...part.matchAll(/<div class="tip">([\s\S]*?)<\/div>/g)].map(m => inline(m[1]));
    const lis = [...part.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(m => inline(m[1]));
    const imgs = [...part.matchAll(/<img[^>]*src="([^"]+)"[^>]*alt="([^"]*)"[^>]*>/g)];
    const caps = [...part.matchAll(/<div class="cap">([\s\S]*?)<\/div>/g)].map(m => inline(m[1]));

    md.push(`### ${idx ? idx + ' ' : ''}${h3}`);
    md.push('');
    const meta = [badge && `**${badge}**`, route && `路径 \`${route}\``].filter(Boolean).join(' · ');
    if (meta) { md.push(meta); md.push(''); }
    if (desc) { md.push(desc); md.push(''); }
    for (const li of lis) md.push(`- ${li}`);
    if (lis.length) md.push('');
    for (const tip of tips) { md.push(`> 💡 ${tip}`); md.push(''); }
    imgs.forEach((m, i) => {
      const src = m[1].startsWith('screenshots/') ? '功能文档/' + m[1] : m[1];
      const alt = inline(m[2]) || caps[i] || h3;
      md.push(`![${alt}](${src})`);
      md.push('');
      if (caps[i]) { md.push(`*图：${caps[i]}*`); md.push(''); }
    });
  }
}

md.push('---');
md.push('');
md.push('## 数据与部署说明');
md.push('');
md.push('- 业务数据、授权文件与上传附件保存在 `教师喊话系统-局域网版/server/data/`，**不纳入 Git**，每台机器各自独立。');
md.push('- 更新程序时先运行 `更新前备份.bat`，只覆盖 `web/` 与服务端程序，再用 `还原数据.bat` 回填数据。');
md.push('- 一体机安装 `客户端安装包/` 中的客户端，服务端为纯 HTTP，访问地址请按实际内网地址填写。');
md.push('');

fs.writeFileSync(OUT, md.join('\n'), 'utf8');
console.log('已生成: ' + OUT);
console.log('章节: ' + sections.length + '  卡片: ' + (html.match(/class="feature"/g) || []).length);
console.log('图片: ' + (md.join('\n').match(/!\[/g) || []).length + '  行数: ' + md.length);
