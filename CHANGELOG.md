# 变更记录（集成副本）

## 1.1.30 — 2026-12-18 09:40（登录页英文名与艺术化重设计 + 客户端去掉「打开管理后台」）

- 用户诉求：登录首页英文名 `Teacher Paging System` 改为 `TEACHER BROADCAST SYSTEM`，首页设计得有艺术感/炫酷并加 logo；教室一体机客户端去掉「打开管理后台」按钮。
- 登录页（`web/assets/LoginPage-Dz_rRU4A.js` + `web/index.html`）：
  - 铃铛图标 → 72px TBS 角标；英文副标 → 全大写等宽宽字距的 `TEACHER BROADCAST SYSTEM`；中文主名改渐变文字（米白→橙→米白）。
  - 定调「工业广播控制台 × 暖黑氛围」：暖黑 #0C0B0A 底 + 橙色径向光晕 + 68px 网格 + SVG 噪点 + 巨型 `TBS` 水印；卡片为深色玻璃面板（backdrop-filter + 橙色发丝边框），输入框/登录按钮/验证码/链接统一暖黑橙调；新增 `SECURE ACCESS / 01` HUD 标签与电波条、角标背后同心环、顶部刻度线。
  - 通过 `.tbs-login` 局部覆盖 shadcn 语义令牌（`--foreground/--card/--primary/--muted-foreground/...`），卡片内组件自动继承暖黑主题，不改动其他页面。
  - 动效：4 组错峰入场序列（`tbsRise`/`tbsLine`，60–100ms 间隔），`prefers-reduced-motion: reduce` 全关；按钮 hover 上浮 + 光晕，输入框橙色 focus ring。
  - 保持 chunk 名不变（路由引用不变），登录逻辑、验证码、注册/条款链接、客户端下载入口全部保留。
- 客户端：`renderer/index.html` 删除 `打开管理后台` 按钮与其 onclick；`src/preload.js` 删 `openAdmin`；`src/main.js` 删 `open-admin` handler（shell 仍用于本地文件打开）。重新打包，MD5 `aeffcafc87dc329097b0f5ab3fee437e`，下载接口一致。
- 文档：`使用指引-各角色操作手册.html` 追加 TBS 角标（页眉 64px + 页脚 20px）与内联 SVG favicon。
- 自检脚本 `_runcheck/copy-selfcheck.cjs` 新增登录页 chunk MD5 基线、`TEACHER BROADCAST SYSTEM` 文案与登录台样式检查、chunk HTTP 响应检查；assets 总字节基线 1582467 → 1582565。
- 验证：真实 Electron 打开 `http://localhost:8080/login` 截图与 DOM 断言（72px 角标、文案、3 个输入框、46px 橙按钮、无横向溢出），`node --check`、部署自检全通过。

## 1.1.29 — 2026-12-17 17:05（英文名统一为 Teacher Broadcast System + TBS 品牌角标）

- 用户诉求：英文名改为 Teacher Broadcast System，客户端与服务器窗口标题统一，TBS 做 logo 角标并设计样式。
- 品牌设计（工业广播台调性）：**TBS 角标 = 橙底墨字（#1A1208）+ 右下 45° 切角（广播票券/台标语义）**，字体 Bahnschrift SemiCondensed 700 + 3% 字距；英文副标 Cascadia Mono/Consolas 全大写宽字距；色板 #FF8A4D→#FF6B2C→#E2521A / 暖黑 #0C0B0A / 米白 #F5F1EA。新增品牌稿 `TBS品牌标识样式.html`（构成、尺寸 22/32/46/72/112、明暗底、色值、落地位置、CSS 片段、标题规范）。
- 客户端：
  - `renderer/index.html` 顶栏改为 TBS 角标 + 中文主名 + Teacher Broadcast System 副标，连接状态点移到品牌右侧；标题 `Teacher Broadcast System · 教室一体机`。
  - `renderer/setup.html` 重做视觉：暖黑卡片 + TBS 46px 角标 + 橙色主按钮；标题 `Teacher Broadcast System · 设备绑定`；步骤压缩为两行以适配窗口；`src/main.js` 绑定窗尺寸 620×520 → 640×600（实测内容 624×541 无滚动无裁切）。
  - `renderer/reading-stage.html` 顶栏 `Reading Stage` → 22px TBS 角标 + `Teacher Broadcast System`，标题 `Teacher Broadcast System · 读书声激励台`。
  - `src/main.js` 主窗/绑定窗标题、托盘提示统一为 Teacher Broadcast System。
- 服务端：`server.cjs` 设置 `process.title = 'Teacher Broadcast System - LAN Server'`，启动横幅新增 `Teacher Broadcast System (TBS) · LAN Server`；`启动服务端.bat` / `start-server.bat` 的 `title` 与 echo 同步改为 Teacher Broadcast System。
- 管理后台：`web/index.html` 增加 `<title>Teacher Broadcast System · 教师喊话系统</title>` 与 `.tbs-mark/.tbs-en` 样式；`web/assets/TeacherLayout-DMnTlcaZ.js` 侧边栏铃铛图标替换为 TBS 角标，副标 `Teacher Talk` → `Teacher Broadcast System`（保持 chunk 名不变，避免路由引用变更；`node --check` 通过）。
- 文档：`使用指引-各角色操作手册.html` 眉标/徽标改为 Teacher Broadcast System · TBS。
- 验证：真实 Electron 截图确认绑定页品牌头部/角标/按钮/步骤完整且无滚动；asar 内三处标题与新品牌串均命中、旧 `Reading Stage` / `Teacher Talk` 无残留；服务端重启、`/health` 正常、外网 Host 模拟 `/config.js` 仍正确；部署自检全通过（基线更新：web/index.html `9a49eaa7…`、server.cjs `8dfd27bd…`、assets 总字节 1582467）。
- 交付：新 Setup 已覆盖 `客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`（76254543 字节，MD5 `03c273d3f631787108ef894eab40dce7`），`/downloads/client-setup.exe` 返回 200。教室一体机需重装新客户端；服务端需更新 `server.cjs`、`启动服务端.bat`（以及 `web/` 目录）后重启；`app.asar` 未改 productName/appId，客户端已有绑定与本地记录不受影响。

## 1.1.28 — 2026-12-17 16:38（隐藏激励台调试面板的「增益」调节，防止人为调高增益作弊）

- 用户诉求：左下角调试面板里的增益可让人为放大读数、让班级更容易达标，隐藏该调节。
- 改动（客户端源码）：
  - `renderer/reading-stage.html`：移除调试面板「增益」滑块（`#dbgGain` / `#dbgGainVal`）及其事件监听和 `.dbg-gain` 样式。
  - `src/preload.js`：不再向页面暴露 `stageApi.setGain`。
  - `src/main.js`：移除 `stage-set-gain` IPC 处理器（注释同步更新）。
  - `src/reading.js`：`setGain()` 改为固定返回 1.0（保留函数名兼容旧调用），读数口径不再可调。
- 验证：`node --check` 三个 JS 通过；重新 `npm run build` 后检查 `app.asar`：`reading-stage.html` 无 `dbgGain`/「增益」、`preload.js` 无 `setGain`、`reading.js` 固定 `gain = 1`，调试面板其余遥测与演示按钮保留。
- 交付：新 Setup 已覆盖 `客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`（76253465 字节，MD5 `ed46152fff904a41c01a75e2192dab42`）；`/downloads/client-setup.exe` 返回 200 且 MD5 一致。服务端未改动，无需重启。

## 1.1.27 — 2026-12-17 15:55（server.cjs 对 license-guard.cjs 缺失容错）

- 现象：部署机只拷了新版 `server.cjs`，启动报 `Cannot find module './license-guard.cjs'`，服务起不来。
- 修复：`server.cjs` 中 `require('./license-guard.cjs')` 改为 try/catch 容错；缺失时打印提示并降级为「授权守卫不阻断」（`/health.license = "disabled"`，`/api/license/status.enforcement.mode = "disabled"`），服务正常启动、其余功能（含端口映射版 `/config.js`）不受影响。保留 `license-guard.cjs` 时行为不变。
- 验证：在缺少 `license-guard.cjs` 的临时副本中以 PORT=18099 启动成功，`/health` 返回 `ok:true, license:"disabled"`，`Host: 61.146.214.126:7788` 下 `/config.js` 下发 `http://61.146.214.126:7788`；正式服务端已重启，部署自检全通过；更新基线 MD5 `0477f576b3f12b6c7163343ac0ace6b2`。

## 1.1.26 — 2026-12-17 15:30（外网端口映射访问：修复 /config.js 固定拼 :8080 导致登录报账号错误）

- 现象：服务端部署后，用外网固定 IP + 端口映射（转发到内网 8080）打开网页，登录提示账号错误/账号不存在。
- 根因：`server/server.cjs` 的 `/config.js` 取 `Host` 的主机名后**固定拼 `:${PORT}`（8080）** 下发 `serverUrl`。外网端口不是 8080 时，前端实际拿到的是 `http://外网IP:8080`（未映射/未监听端口），随后所有 `/rest/v1/*` 请求都发错端口而失败，本地缓存里用户表为空，登录即报账号错误。局域网直连 8080 或映射同端口时不触发。
- 修复：`/config.js` 改为**原样沿用访问者的主机+端口**，并支持反向代理头 `X-Forwarded-Host` / `X-Forwarded-Proto`；HTTP 80 映射不再画蛇添足加 :8080，HTTPS 反代也能下发 https 地址。
- 自检脚本 `copy-selfcheck.cjs`：`/config.js` 断言改为严格匹配当前访问 host（含端口），新增端口映射模拟检查（`Host: 203.0.113.9:18080` 应下发 `http://203.0.113.9:18080`）；更新 server.cjs 基线 MD5 `07b9cfa7fad54439232512d2f9ca223b`。
- 验证：本机 Host、外网端口映射（18080/80 两例）、反代（https+8443）三种场景 `config.js` 下发均正确；以模拟外网 Host `203.0.113.9:18080` 读取 `/rest/v1/users` 正常返回；部署自检全通过。前端 bundle 未改动，已部署的其它电脑只需替换 `server/server.cjs` 并重启服务端。

## 1.1.25 — 2026-12-17 14:05（授权：30 天宽限期 + 到期自动转轻阻断）

- 用户诉求：把「轻阻断」与「宽限期」一起做，宽限期到期后自动转轻阻断。
- 新增 `server/license-guard.cjs`（独立模块，可单测，不依赖其它模块）：
  - `enforcement()` 三档：`ok`（有效授权 valid/expiring）/`grace`（宽限期）/`blocked`（轻阻断已生效）。
  - 无有效授权（missing / invalid / expired / machine_mismatch）时，首次检测写 `server/data/license-grace.json` 记录起始时间，给 **30 天**宽限期；记录落盘，**重启服务端不重置**，跨实例持久。
  - 到期自动转 `blocked`；重新签发有效授权后立即恢复 `ok` 并删除宽限期记录，之后再失去授权重新起算 30 天。
  - `isContentWrite()` 定义轻阻断范围：仅 `/rest/v1/` 下 `messages / announcements / file_transfers / homework / reading_events` 的 POST/PATCH/PUT/DELETE、`/storage/v1/object/` 上传、`/functions/v1/process-scheduled-*` 定时发布；**读取、登录（users PATCH 与 operation_logs）、后台管理（含 reading_rules）、授权状态、静态资源一律放行**。
  - 拒绝时 403 `LICENSE_BLOCKED`，附 state / graceDays / graceSince；授权状态计算带 15s 缓存，避免每请求验签。
- `server/server.cjs`：主路由 try 开头挂 `guard.check()`；`/api/license/status` 附 `enforcement`；`/health` 附 `license` 档位（ok/grace/blocked）。
- `web/index.html`：新增 ES5 内联授权横幅（`wb-license-banner`），XHR 读状态接口，grace 显示剩余天数、blocked 显示已暂停新内容，可关闭；不推挤布局、不改前端 bundle。
- 自检脚本 `copy-selfcheck.cjs` 增加 license-guard / 横幅 / 状态接口 enforcement / health.license / 宽限期记录提示，并更新 3 个 MD5 基线（index.html `bb62b8f0…`、server.cjs `96d382af…`、license-guard.cjs `74287e71…`）。
- 验证：`_runcheck/test-license-guard.cjs` 9 项单测全通过；重启服务端后真实端到端模拟「移走 license.json → grace 30 天 → 起点改 31 天前 → blocked（POST messages 403、GET 200、health.license=blocked）→ 恢复授权 → ok」，数据基线不变（messages 19 / users 4 / reading_events 76），无残留文件；部署自检全通过。
- 部署到别的电脑时无需额外配置；宽限期记录随 `server/data/` 一起拷贝即可，未签发授权的目标机自动获得 30 天全功能可用期。

## 1.1.24 — 2026-12-17 11:26（排行末列文案改为「累计 N 分钟」）

- 用户诉求：「4 分」容易被误读为评分/得分，改为「累计 4 分钟」，其他列不动。
- 改动（`renderer/reading-stage.html`，仅激励台排行列表）：
  - `renderRanking()` 末列由 `it.holdMinutes + ' 分'` 改为 `'累计 ' + it.holdMinutes + ' 分钟'`；0 次班级仍显示 `--`，名次、班级名、`N 次` 三列文案与单位均未改。
  - 仅做必要的排版适配：`.row` 最后一列宽 `72px → 96px`（前三列 `34px / 1fr / 64px` 不变），`.row .num` 增加 `white-space:nowrap` 防换行。
- 验证：真实 Electron（1366×768，mock 排行）DOM 断言 6 行末列均为 `累计 N 分钟`、文本宽 86px ≤ 列宽 96px、无换行无溢出，`N 次` 列保持原样、列间无重叠 → PASS；asar 内已含新文案且无旧文案残留。
- 重新 `npm run build`，新 Setup 已覆盖 `客户端安装包/`；MD5 `ca22887d784a9213f14ad22980abd6a2`，`/downloads/client-setup.exe` 返回 76253638 字节且 MD5 一致。服务端无需改动、无需重启。

## 1.1.23 — 2026-12-17 11:12（主标语艺术化：铭牌刻印式排版）

- 用户诉求（前端设计）：「朗朗书声，筑梦前行！」设计得有艺术感。
- 定调：受众为 3 米外的全班学生，界面身份为工业仪表台 → 不走毛笔水墨/国潮混搭，做**铭牌刻印式排版**；不加外部字体（一体机离线），靠字重、字距、色彩、错位与刻度引线建立辨识度。记忆点＝橙金渐变的第二行。
- 改动（`renderer/reading-stage.html`，仅激励台页面）：
  - `h1` 改为 `h1.motto` + 两个 `.motto-line`：第一行暖白实心，第二行 `.grad` 用 `linear-gradient(96deg,#fff2df,var(--gold),var(--accent))` + `background-clip:text` 做橙金渐变刻字，并 `margin-left:.4em` 向右错位；`@supports` 之外保留 `color:var(--gold)` 可读兜底。
  - 中文标点「，」「！」缩为 `.7–.8em` 橙色节奏点，感叹号微旋 -7deg；`.motto::before/::after` 加左侧刻度引线与发丝短线。
  - 一次编排好的入场 `mottoIn`（0 / 100 / 200ms 错峰），沿用 `html.motion` 守卫；`prefers-reduced-motion`、`html.no-motion` 与 1 秒透明兜底的检测列表均补入 `.motto-line, h1.motto em`，防止动画不推进导致标题消失。
  - **构图调整**：`.hero-copy{position:relative}`，`.meta-row` 改为绝对定位到 kicker 同一行右侧（chip 缩到 `10px / 5px 10px`），把标题下方的整条空白让给奖励字幕；`.reward-flag` 回到 `top:calc(100% + 4px)`、`padding:4px 18px`、`font-size:17px`。
- 验证：真实 Electron 三档截图（1920×1080 / 1600×900 / 1366×768）无溢出、无遮挡、无脚本报错；1366 DOM 断言 `标签行 70–95 / 仪表 71–269 / 字幕 289–320 / 波形顶 323`，字幕同时位于标签行与仪表下方、波形上方，水平中心 459＝标题区中心 459，渐变 `webkitTextFillColor=transparent` 生效 → PASS。
- 服务端无需改动、无需重启。新包 MD5 `c417d33823a2ea6f03e0ab52c2d24371`，下载接口返回 76253714 字节。

## 1.1.22 — 2026-12-17 11:05（名言改用中文破折号并补感叹号）

- 用户诉求：`----` 换中文破折号「——」，破折号前加感叹号 → `为中华之崛起而读书！——周恩来`。
- 改动（`renderer/reading-stage.html`）：仅 `h1 em` 文案；asar 中已无 `----周恩来` 残留。
- 顺带修复 1.1.21 遗留的布局问题：新名言使标题区变高，1366×768 下奖励字幕底边 358px 压到波形面板顶 337px（重叠 21px）。
  - `.reward-flag` `top` 由 `calc(100% + 2px)` 改为 `calc(100% - 26px)`（上移进 hero 下沿空白），`padding` 由 `9px 22px` 收窄为 `6px 22px`，字号 18px 不变。
  - 用 DOM 断言（真实 Electron，1366×768）复测：`flagTop=287 flagBottom=324 waveTop=337`（留 13px 缝）、字幕水平中心 459 = hero 中心 459、`emRight=534=copyRight`（名言不溢出）→ PASS。
  - 1600×900 截图确认标语、名言、奖励字幕、波形与排行榜均无遮挡。
- 服务端无需改动、无需重启。新包 MD5 `c291b5a2c148d87149e91863490f2aeb`，下载接口返回 76252809 字节。

## 1.1.21 — 2026-12-17 10:46（更换主视觉标语与名人名言）

- 用户诉求：白色大标题改为「朗朗书声，筑梦前行！」；原橙色副标题三字（界面为「激励台」，用户称"奖励台"）改为「为中华之崛起而读书----周恩来」。
- 改动（`renderer/reading-stage.html`）：
  - `<h1>` 主标语拆两行（`朗朗书声，<br>筑梦前行！`），保持白色大字；字号 `clamp(44px,4.2vw,76px)`、`line-height:.98`，避免 10 字一行溢出 hero 左列。
  - `h1 em` 由相对 `.58em` 改为独立 `clamp(17px,1.8vw,28px)` 金色题注、`margin-top:12px`；长名言不再随大标题放大，宽屏窄屏都能落在左列内。
  - 奖励字幕 `top` 由 `calc(100% + 6px)` 微调为 `+2px`，为新标语变高后腾出与波形面板之间的缝隙。
  - 标题栏 `读书声 · 激励台` 与 `<title>` 属窗口标识，未改动（长名言不适合窄标题栏）。
- 验证：真实 Electron 在 1920×1080 / 1600×900 / 1366×768 三档截图，标语两行大字、名言题注、奖励字幕、波形与排行榜均无溢出、无遮挡；脚本无报错。
- 服务端无需改动、无需重启。新包 MD5 `38b4b01d085023a33c6e95dd4c831d1c`，下载接口返回 76252917 字节。

## 1.1.20 — 2026-12-17 10:35（奖励字幕移至上方居中空白带）

- 用户反馈：右侧列表下方仍不理想，上方中间有空白，字幕应放到那里。
- 改动（`renderer/reading-stage.html`）：
  - `rewardFlag` 从 `.rail` 内移到 `.hero` 内，`.hero` 增加 `position:relative` 作为定位基准；
  - `.reward-flag` 改为 `top:calc(100% + 6px); left:0; right:0; margin:0 auto; width:max-content`，即 hero 下沿与波形面板之间那条空白带的水平居中位置；`text-align:center`，`border-top:3px` 橙色顶线替代原 `border-left`；padding 收窄到 `9px 22px` 以适应较窄的空白带。
  - 水平居中改用 `margin:auto` 而非 `transform:translateX(-50%)`，避免与 `@keyframes flag` 的 transform 动画冲突。
- 验证：真实 Electron 在 1920×1080 / 1600×900 / 1366×768 三档截图，字幕均位于上方空白带居中，不遮挡标题、声压仪表、波形与排行列表；无脚本报错。
- 服务端无需改动、无需重启；服务端 1.1.19 的 `school_id` 补全修复仍生效。
- 新包 MD5 `62b448d33884767d77c05e8a9fdde0e5`，`/downloads/client-setup.exe` 返回 76252601 字节。

## 1.1.19 — 2026-12-17 10:29（修复上报被 422 拒收 + 奖励字幕移至右侧空白区）

- **"排行还是 0" 的真正根因**：
  - 已装客户端 asar MD5 与 1.1.18 构建完全一致（`2107b1ea…`），版本不是问题；配置 `readingGrade=高一A级`、`classroomId=1111`、`serverUrl=http://10.180.4.9:8080`、`readingSchoolId=""`。
  - 客户端 `triggerReward` 上报 `school_id: ""`（单校模式未配置学校 ID），而服务端 `REQUIRED_BY_TABLE.reading_events` 把 `school_id` 列为必填且 `validateWrite` 拒绝空串 → **422 `缺少必填字段：school_id`**，`.catch()` 只写日志，用户看不到。达标动画/字幕照常弹出，但事件永不入库 → 排行恒为 0。
  - 实测复现：`POST /rest/v1/reading_events`（school_id="") → `422 {"message":"缺少必填字段：school_id"}`。
- **修复**：
  - 服务端 `privacy/privacy-middleware.cjs`：仅 `reading_events.school_id` 允许空串（其余表/字段仍严格校验）。
  - 服务端 `server.cjs` POST 分支：`reading_events` 缺 `school_id` 时按本年级规则所属学校、兜底 `db.schools[0].id` 补全后再 `upsertReadingDaily`，保证日聚合 key 一致。已重启 8080（新 PID 9532）。
  - 客户端 `src/reading.js`：上报时用 `rules.school_id`（effective 返回的 `schoolId`）兜底，双保险。
- **端到端验证**：空 `school_id` 上报 → 201 且补全为 `mxihtbso5wytraivkur`；日排行 `1111` 班 `times=1`、峰值 70 dB；随后 DELETE 测试事件与对应 `reading_daily` 聚合，复核恢复 `activeClasses=0`，未留测试脏数据。
- **奖励字幕位置**：`#rewardFlag` 从左侧 `.stage-main` 左上角（`left:48px;top:62px`，压住"读书声 激励台"大标题）移到右侧 `.rail` 列表下方空白区（`right:26px;bottom:96px`），并加大字号至 18px、近黑实底 + 橙色描边 + 阴影、右对齐。真实 Electron 截图 1600×900 与 1366×768 确认清晰、不遮挡标题/仪表/波形/排行列表。
- 验证：内联脚本与 `node --check` 通过；asar 4 项标记齐全；新包 MD5 `0ba6b0a63144ab655c7200af0f29ec79`，`/downloads/client-setup.exe` 返回 200（76252475 字节）；服务端 health 200。

## 1.1.18 — 2026-12-17 10:16（修复排行次数恒为 0 的根因：规则字段映射）

- **根因**：服务端 `/api/reading/effective` 返回 camelCase 规则（`timeWindows / thresholdDb / holdSeconds / frameRatio / cooldownSeconds / maxRewardsPerSession`），而客户端 `reading.js` 一律按 snake_case 读取（`time_windows / threshold_db / ...`）。`doLoadRules()` 直接把 `s.rule` 赋给 `rules`，导致 `parseWindows(rules)` 拿到空数组 → 1.1.16 的 `inActiveWindow()` 恒为 false → 永不判定达标、永不上报 `reading_events`，排行自然永远是 0；同时阈值/持续/上限全部退化成默认值（60 / 5 / 5）。
  - 复现脚本 `_runcheck/diag-rule-mapping.cjs` 用服务端真实结构复现：`threshold=60 holdSeconds=5 maxRewards=5 events=0`；修复后 `threshold=30 holdSeconds=1 maxRewards=10 events=1`。
- **修复**（`客户端源码/src/reading.js`）：
  - 新增 `normalizeRule()`，把 camelCase 映射为 snake_case 后再赋给 `rules`（含 `timeWindows → time_windows`、`schoolId → school_id`）；日志补打持续秒数与时段数。
  - `inActiveWindow()` 增加兜底：本地 `parseWindows(rules)` 无匹配时，用服务端 `schedule.currentWindow` 再判一次，避免规则同步延迟误判。
  - 无服务端改动、无需重启 8080；`reading_events / reading_daily` 仍为 0 属真实历史，未造测试数据。
- **界面诊断**（`renderer/reading-stage.html`）：排行空态说明行追加「当前规则：阈值 X dB / 需连续 Y s / 时段 A–B」；`holdSeconds > 60` 时红字提示"声音稍有中断即重新计时，很难达标，建议 5–10 s 并把时段设为 20 分钟"；无时段配置时提示"未检测到读书时段配置"。首次拿到遥测后自动刷新一次排行使说明即时可见。
- **现场规则配置提示**：当前 `高一A级` 规则为阈值 60 dB、`hold_seconds=120`、时段 `10:05–10:10`（仅 5 分钟，且 10:12 已结束，下次为明天 10:05）。即使修好映射，连续 120 秒无中断也几乎不可能达成，需级长把持续秒数改到 5–10 s 并把时段设为 20 分钟。
- 验证：内联脚本语法通过；真实 Electron 截图（空排行 + `MOCK_HOLD=120`）显示诊断行与红字警告且无溢出；三套回归用例（时段守卫 / 奖励上限常驻 / 真实规则结构）全 PASS；asar 6 项标记齐全；新包 MD5 `9ca08f2fa4ae864937f3e286ed280c92`，`/downloads/client-setup.exe` 返回 200（76252679 字节）。

## 1.1.17 — 2026-12-16 21:15（读书时段内激励台全程常驻）

- **问题**：`triggerReward` 在 `rewardsThisSession >= max_rewards_per_session`（默认 5 次）时直接调用 `stop()`，而 `stop()` 会 `closeStage()` 并把当前时段记入 `dismissedWindowKey`，导致读书中途激励台自动关闭且本时段内不再重开（表现"一会儿就没了"）。
- **修复**（`客户端源码/src/reading.js`）：
  - 达到奖励上限仅记录 `rewardsCapKey = currentWindowKey()`（按时段 key 计），**不再 `stop()`/`closeStage()`**，激励台与麦克风采集中保持到读书时段结束。
  - 达到上限后状态机进 `COOLDOWN` 再回 `IDLE`，此后高声输入不再发奖/上报（`IDLE`/`WARMING` 分支增加 `rewardsCappedNow()` 短路）。
  - 换到下一个读书时段 key 或重新开启采集（`beginCapture`）时上限自动解除。
- **验证**：`_runcheck/test-stage-persist.cjs`（上限=1，持续高声 5s）：`stageCreated=1 stageClosed=0 stageOpen=true enabled=true events=1 state=IDLE => PASS`；既有 `test-reward-window.cjs` 两用例仍全过。`node --check` 通过；asar 4 项标记齐全；新包 MD5 `975f6ae774e561375b6dbc03c9b51a2e`，`/downloads/client-setup.exe` 返回 200（76251792 字节）。

## 1.1.16 — 2026-12-16 21:10（达标 +1 窗口仅限读书时段）

- **问题**：级长规则的新版时段存于 `time_windows`，兼容旧字段 `active_windows` 为空串；客户端 `inActiveWindow()` 对空串默认"全天有效"，导致非读书时段只要采集在跑仍会判定达标并弹出 `reading-reward.html`（900×600「读书声 +1」窗）。
- **修复**（`客户端源码/src/reading.js`）：
  - `inActiveWindow()` 改为统一用 `parseWindows(rules).some(w => windowContains(w, d))` 判定：覆盖 `time_windows`（新）与 `active_windows`（旧），**未配置任何时段时视为非时段**，不再默认全天放行。
  - `onFrame` 非时段守卫增加状态复位（`WARMING/REWARD/COOLDOWN → IDLE`），仅保留波形观察。
  - `triggerReward()` 与 `showReward()` 增加同时段双保险校验，任何路径都不会在非读书时段弹出 +1 窗口或上报 `reading_events`。
- **验证**：单元脚本 `_runcheck/test-reward-window.cjs` 两用例全过 —— 非读书时段：`rewardWindows=0 eventPosts=0 state=IDLE`；读书时段内：`rewardWindows=1 eventPosts=1` 正常触发。`node --check` 通过；asar 4 项标记齐全；新包 MD5 `aa7b415c33fd7fa758ccc64ac93da4b4`，服务端 `/downloads/client-setup.exe` 返回 200（76251563 字节）。

## 1.1.15 — 2026-12-16 20:55（波形细化 + 排行为空修复）

- **波形不再放大**：
  - 原因：`canvas` 固定 `1600×220` 属性被 CSS 拉满整列剩余高度（1080p 下约 600px 高），纵向拉伸 ~3 倍；同时自适应量程会把安静环境几 dB 噪声拉满全高，观感又粗又"放大"。
  - 修复：画布按 CSS 实际尺寸 × `devicePixelRatio` 重建并按 CSS 像素绘制（不再拉伸、高分屏清晰）；主波形改用固定 `-80~0 dBFS` 量程 + 20dB 主刻度/10dB 次刻度 + 时间轴（-Xs / 现在）+ 单位标签；曲线 1.6px 圆角折线 + 二次贝塞尔平滑 + 柔光/渐变面积 + 末端亮点；面板高度收为 `clamp(220px,34vh,380px)`，主区 `space-between` 均衡分布；窗口 `resize` 自动重绘；调试面板小图同样走清晰绘制。
- **排行榜为空的原因与修复**：
  - 原因：排行只统计 `reading_events` 达标事件，而当前库 `reading_events=0 / reading_daily=0`（尚未有"读书时段内连续达到阈值"的达标上报），所以接口返回 `items:[]`，前端显示空白。
  - 服务端 `readingRankings`：先登记本年级全部班级（0 次也上榜），事件按 `classroom_id` 归属年级兜底匹配历史/自动识别缺失的 grade；返回新增 `activeClasses`。已重启 8080 服务生效，实测 `高一A级` 日/周/月均返回 2 个班级（1111 / 高一A1，0 次）。
  - 前端 `renderRanking`：`activeClasses=0` 时不把 0 次班级放上领奖台，显示说明条「本周期暂无达标记录，以下为本年级全部班级；在读书时段连续达到阈值后自动计入排行」并列出全部班级；有达标后恢复正常领奖台+排行列表。无班级时提示"本年级暂无班级或达标数据"。
- 验证：内联脚本语法通过；真实 Electron 截图走查 1920×1080 / 1600×900 / 1366×768 三档（含空排行状态）无溢出、无脚本报错；asar 6 项标记齐全；服务端 `/downloads/client-setup.exe` 返回新包 76251386 字节。
- 交付：`教师喊话系统-局域网版/客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `d751f0775dae148c1aff428d0933f9d1`。

## 1.1.14 — 2026-12-16 20:45（修复激励台最小化后无法找回）

- **根因**：激励台窗口 `skipTaskbar: true` 且托盘无恢复入口；全屏态下 `setFullScreen(false)` 是异步过渡，紧跟着 `minimize()` 可能被忽略；即便最小化成功，任务栏无按钮、托盘也无“显示激励台”，窗口等于消失。
- **修复**：
  - `reading.js`：激励台 `skipTaskbar: false`（任务栏保留按钮、带标题「读书声 · 全屏激励台」）；新增 `showStage()`（已存在则 `restore()` + `show()` + 置顶 + 回到全屏，未打开且采集开启则重开）、`noteStageMinimized()`；记录最小化前是否全屏，任务栏直接点回时由 `restore` 事件自动回全屏；`getState()` 增加 `stageMinimized`。
  - `main.js`：`stage-window` 的 `minimize` 分支改为等 `leave-full-screen`（含 500ms 兜底）后再 `minimize()`，并同步 `setSkipTaskbar(false)`；托盘菜单新增「恢复读书激励台（已最小化）/ 显示读书激励台 / 打开读书激励台」；左键单击托盘在激励台最小化时直接还原，否则打开主界面；再次启动客户端（`second-instance`）也会优先还原激励台；状态变更同步刷新托盘菜单。
  - `preload.js` 无需变更（沿用 `stage-window` IPC）。
- 验证：真实 Electron 最小化恢复测试 `opened=true → minimize 后 minimized=true/visible=false → showStage 后 minimized=false/fullscreen=true/visible=true`，结果 `PASS`；`node --check` 通过；asar 6 项标记齐全；服务端 `/downloads/client-setup.exe` 返回 200 / 76250071 字节。
- 交付：`教师喊话系统-局域网版/客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `8c790b89166919bfe811ab02a8badca4`。

## 1.1.13 — 2026-12-16 20:40（激励台重布局 + 最小化/最大化/关闭）

视觉方向：工业仪表 × 暖调近黑（保留橙/金身份，压缩工业展示字 + 等宽数字 + 分格电平条 + 大波形主视觉）。

- **窗口控制**：激励台改为可拖动无边框窗口（`resizable/movable/minimizable/maximizable`），新增自定义标题栏：左侧品牌 + 时段 + 时钟，右侧 `最小化 / 最大化↔还原 / 关闭` 三个 48px 按钮（`win-btn`，含 hover/active/focus-visible/危险态），标题栏双击也可切换最大化。
- **IPC**：`main.js` 新增 `stage-window`（按发送方窗口操作：最小化先退全屏再 minimize；最大化↔还原为 86% 工作区居中窗口，上限 1600×920）；`preload.js` 的 `stageApi` 新增 `windowAction` / `onWindowState`；`reading.js` 在 `did-finish-load` 及 maximize/unmaximize/enter/leave-full-screen 时推送窗口状态，按钮图标随状态切换。
- **布局重写**（`reading-stage.html`）：左侧「英雄区（大标题+班级/时段）+ 声压读数仪表（大数字+分格电平条+状态/剩余时段）+ 整块常驻波形主视觉 + 页脚」；右侧独立排行轨道（标题/周期 Tab/领奖台/列表/口径）。原有全部 ID 与遥测、调试面板、奖励浮标、排行逻辑保留。
- **可见性守卫**：入场动画改为仅在 rAF 真实产帧后启用（`html.motion`），并加 1s 兜底检测：若仍有元素停在透明态则切 `html.no-motion` 强制可见，避免锁屏/远程桌面下整页发黑。
- 验证：`node --check` 3 文件 + 内联脚本语法通过；真实 Electron 渲染截图走查 1920×1080 / 1600×900 / 1366×768 三档无溢出；真实 IPC 实测：最大化→`max=true, mode=restore`，再点→还原为 1600×888 居中 `mode=max`，最小化→`minimized=true`；asar 8 项标记齐全；服务端下载返回新包（76249149 字节）。
- 交付：`教师喊话系统-局域网版/客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `63711220d147362c5705a0ed11ec9535`。

## 1.1.12 — 2026-12-16 20:06（麦克风静音定位 + 遥测解阻塞）

真实 Electron 采集诊断（`_runcheck/diag-capture.js`）给出确定性结论：

- 采集窗稳定发帧 `158 帧 / 7.9s ≈ 20fps`，权限放行、`AudioContext=running`、轨道 `live`，设备 `Default - 麦克风 (USB Audio Device)`；但**每帧 dBFS 恒为 -120（RMS=0）**，独立 `getUserMedia` 探测同样读到全 0。
- 即：链路没断，是**麦克风输入本身静音**（Windows 麦克风隐私权限 / 默认输入设备 / 输入音量为 0 / 未插麦）；原波形固定 30~100 量程把低电平压平成贴底直线，看起来"不动"。上一版"无需再改代码"的结论在此被修正：代码仍有两个可改进点。

本版修复：

- **遥测不再被网络拖死**（真实 bug）：`getTelemetry()` 原先 `await loadRules()` + `await fetchTodaySummary()`，而 `api` 超时 12 秒，服务端慢/不可达时 500ms 波形轮询会被拖住。改为后台触发 + 缓存读取，实测由"最多 12s"变为 2ms 同步返回。
- **主波形画真实麦克风 dBFS**：新增 `rawHistory`（原始 dBFS 序列，不换算、不限幅），`drawWave` 支持 `auto` 自适应量程与量程标签，低电平也能看到起伏；调试面板仍用相对 dB 对照阈值。
- **诊断直接摆到全屏窗口**：新增 `lwDiag` 行显示 `帧 xx/s · 设备名 · 采样率 · 峰值 dBFS · AudioContext 状态 · 轨道状态`；区分「未收到采集帧」「麦克风持续静音（检查权限/默认设备/音量）」「权限被拒」「设备被占用」「轨道被静音」并在波形上直接提示。
- 采集页回报设备列表、轨道 label/settings、`muted`/`readyState`、帧内 peak 与帧计数；`onmute`/`onunmute` 主动上报；`NotReadableError` 单独标记 busy。
- 隐私口径不变：仍只传 dbfs/peak/frames/frameMs 数值，无音频样本；非读书时段零上报。
- 验证：`node --check` + 内联 JS 语法通过；真实 Electron 复测新状态字段齐全且 20fps；遥测同步返回 2ms；asar 8 项标记核验齐全；服务端 `/downloads/client-setup.exe` 返回新包（76246680 字节）。
- 交付：`教师喊话系统-局域网版/客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `2b50f6461cada1b165d73ca6f7cb5591`。

## 诊断结论 — 波形显示全链路验证（2026-12-16 20:00）

用户反馈装新版后波形仍不动、激励台 `MIC` 一直显示 `--`。用真实 Electron 逐环节验证，锁定问题不在代码：

- 真实 Electron 加载激励台页面 + 注入遥测，`stageApi` 注入成功、`pollTelemetry` 正常更新 DOM：`MIC -35 dBFS` / `lwDb=55.0` 全部正确显示 → 前端绘制链路完好。
- 真实引擎 `getTelemetry()` 正常返回（rawDbfs/micStatus/history 齐全）→ 主进程遥测完好。
- 服务端 `/downloads/client-setup.exe` 实测返回最新包 MD5 `cc7d07fd`（含 MIC 探针）→ 下载链接正确。
- `MIC` 停在初始值 `--` 的唯一解释：一体机运行的客户端不是最新包（旧客户端未退出导致安装被跳过，或一体机指向了原始项目服务端的旧包 MD5 `802d8a91`，时间 12-15 17:12）。
- 结论：**无需再改代码**。安装时必须完全退出旧客户端，并从集成副本服务端下载/本地最新 Setup 重装，装后波形卡片应显示 `MIC xx dBFS` 而非 `--`。

## 1.1.11 — 2026-12-16 19:55

用真实 Electron 加载采集页逐环节诊断，定位 MediaStreamSource 取数兼容性隐患并加探针，让下次一眼看清问题所在。

- 诊断结论：用真实 Electron 验证，振荡器→Analyser 采样链路能读到 dbfs=-15.1（数学/定时器/IPC 全通）；而 MediaStreamSource 这条路径在无音频设备环境恒读到静音——确定无头环境无真实声卡所致，但暴露采集页对单一取数 API 与音频图渲染的依赖。
- 采集页 `reading-capture.html` 三处加固：① `analyser` 经 0 增益 sink 连到 `ctx.destination`（部分 Chromium/Electron 下外部 MediaStreamSource 必须连 destination 才渲染，否则恒静音；0 增益不外放、不啸叫）；② 双路取数 `getFloatTimeDomainData` + `getByteTimeDomainData` 取较大 RMS，规避单一 API 在特定音频栈恒为 0；③ 每帧持续 `resume()` suspended 的 AudioContext（已在上版）。
- 原始电平探针：`onFrame` 记录原始 dBFS（`lastRawDbfs`/`peakRawDbfs`）并入遥测；激励台波形卡片新增 `MIC xx dBFS` 标签——持续约 -120 表示麦克风没采到声音（标红并提示检查设备/权限），正常说话应为 -60~-20。据此可立即区分"麦克风没声音"与"换算/阈值问题"。
- 达标判定与隐私口径不变：仍只传 dbfs/frameMs 数值、无音频样本；非时段零上报。
- 验证：`node --check` 三文件 + 内联 JS 语法通过；真实 Electron 采样链路验证（振荡器 dbfs=-15.1）通过；asar 内 4 项标记核验齐全。
- 交付：`教师喊话系统-局域网版/客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `cc7d07fdeb7116c6607b89040a4384a9`（已同步交付目录）。

## 1.1.10 — 2026-12-16 19:40

修复「放了歌波形仍一点不动」的真正根因：隐藏采集窗的采样循环用 `requestAnimationFrame`，Chromium 对 `show:false` 的不可见窗口会把 rAF 暂停/节流到几乎不执行，导致一帧都采不到。此前几版只改权限/校准/时段，均未触及采样机制。

- 采集页 `reading-capture.html`：采样循环 `requestAnimationFrame` → `setInterval(sendDb, 50)`（20fps），并在每帧检测 `AudioContext.state==='suspended'` 时持续 `resume()`，保证隐藏窗口下也能持续采到真实声压。
- 采集窗 `reading.js`：`webPreferences.backgroundThrottling=false`，关闭后台节流，保证定时器在不可见窗口照常运行。
- 主进程 `main.js`：`app.whenReady()` 前 `appendSwitch`：`autoplay-policy=no-user-gesture-required`、`disable-background-timer-throttling`、`disable-renderer-backgrounding`、`disable-backgrounding-occluded-windows`。
- 达标判定与白名单上报口径不变（仍严格限读书时段）；隐私红线不变（只发 dbfs/frameMs 数值，无音频样本）。
- 验证：`node --check` 三文件 + 采集/激励台内联 JS 语法通过；端到端冒烟（采集窗参数 false、启动信号 1 次、状态回传 ok、波形有数据且 dB 随声压起伏 61.9~70.7、非时段 POST=0）通过；asar 内 5 项修复标记核验齐全。
- 交付：`教师喊话系统-局域网版/客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `23b55ebbe1773d57b8943fa15cec17d9`（已同步交付目录）。

## 1.1.9 — 2026-12-16 19:32

排查「别的电脑用服务器 IP 访问网页白屏」：服务端侧全部正常（health 200、8080 监听、config.js 按请求主机动态生成地址、97 个 chunk 齐全、JS 语法无误、子路由 SPA 回退正常、资源均 no-cache），定位为前端资源同步 + 缺少错误兜底。

- 全局错误兜底：`main.tsx` 增加 `window.error` / `unhandledrejection` 捕获，任何运行时崩溃改为显示可读错误页（含堆栈与截图提示），不再整页白屏，便于定位真实原因。
- 前端整体重建同步：重新 `vite build` 并用新产物整体覆盖 web（index.html 含平台注入脚本 + 正确 hash，assets 99 文件，入口 97 chunk 零缺失，node --check 通过）。
- 说明：本次未改任何业务逻辑；若刷新后仍白屏，可直接看到错误页文字，据此继续定位。

## 1.1.8 — 2026-12-16 19:24

彻底排查「波形还是不动」——根因在采集链路本身，非前端绘制：隐藏采集窗的麦克风权限从未授权 + 启动信号竞态。

- **麦克风权限授权**：`main.js` 在 `app.whenReady` 注册 `setPermissionRequestHandler`，对 `media` 权限放行。此前 1×1 隐藏窗口 `file://` 下 `getUserMedia` 被 Electron 默认拒绝，采集页 `.catch()` 只写隐藏 console，用户看不到——这是波形一直不动的真正原因。
- **启动信号竞态修复**：`reading-start` 改为在采集页 `did-finish-load` 后发送（原来 `loadFile` 后立即发，页面脚本尚未注册 `onStart`，信号丢失）；`beginCapture` 去掉立即发送，窗口已存在时幂等补发。`reading-capture.html` 的 `startMic` 加 `if(running||stream) return` 防重复启动。
- **故障可见**：采集页通过 `readingApi.sendStatus` 回传授权状态（starting/ok/denied/no-device/unsupported），主进程存遥测层 `micStatus`，激励台波形卡片显示真实状态与处置提示（权限被拒→Windows 隐私设置；无设备→检查麦克风），不再无限显示"正在连接"。
- 验证：`node --check` 四文件通过、内联 JS 语法校验通过、真实时序冒烟（加载前不发/加载后发1次、状态回传 ok、波形 74dB、非时段 POST=0）通过、asar 核验全部标记齐全。
- 交付：`客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `a8ef343cfacee8e808dae82cf96d3afb`。

## 1.1.7 — 2026-12-16 19:13

修复「波形一点不动」并放大波形：根因是激励台窗口只在读书时段自动打开、采集窗也只在时段内启动，非时段看到窗口时没有真实麦克风帧进来。

- 自动采集：激励台页面一加载即通过 `stage-ensure-capture` 请求启动麦克风采集（`ensureCapture()`，幂等不重复），波形显示真实声压；达标判定/事件上报仍严格限定读书时段，非时段只观察波形不上报（冒烟验证 POST=0）。
- 去掉演示波形：移除主界面波形卡片的「演示波形」按钮及相关 JS/高亮逻辑；波形来源明确为麦克风实时采集。调试面板内的演示模式保留供开发调试。
- 布局：内容区改为靠上排布（去 `margin:auto` 顶底），标题字号收紧，波形卡片 `flex:1` 撑满剩余高度，canvas 随容器放大，消除上方大片空白；遥测轮询 500ms 更跟手。
- 验证：`node --check` 三文件通过、内联 JS 语法与 DOM id 校验通过、隔离冒烟（打开即采集/波形有数据/非时段零上报/幂等）通过、asar 核验改动标记齐全。
- 交付：`客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `3962d77b8a0afb6ba2f86ed8373eed05`。

## 1.1.6 — 2026-12-16 18:58

修复「波形又不动了」：非读书时段波形静止的根因是采集窗只在时段内启动，且帧在 `onFrame` 开头被时段判断挡掉、不写入波形历史。

- 波形观察与业务判定解耦：`onFrame` 去掉开头的时段门槛，只要采集开着（自动时段或手动），波形 history 就随麦克风实时更新；达标判定/事件上报仍在时段守卫之后，非时段只观察不产生数据（隔离冒烟验证非时段 POST=0、达标 0）。
- 演示开关前移：常驻波形卡片头部新增「▶ 演示波形」按钮，非时段/无麦克风时一键驱动波形，无需展开调试面板；按钮高亮与演示状态同步，调试面板内演示按钮保留。
- 待机提示：无波形数据时画布显示"待机中·读书时段或开启采集后自动显示波形，也可点演示波形"，避免误判为故障。
- 验证：`node --check` 通过、内联 JS 语法与 DOM id 校验通过、非时段采集波形更新(75dB/history 4)与数据隔离冒烟通过、asar 核验修复标记齐全。
- 交付：`客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `53b229cdfa738432a6268d76e407d4e8`。

## 1.1.5 — 2026-12-16 18:52

按实际课时调整默认读书时段，并把实时声压波形常驻到全屏窗口主界面。

- 规则默认时段：新建规则预置由 08:00–08:45（45 分钟）改为 **08:00–08:20（20 分钟）**；级长可在后台按需改起止时间。已保存的年级规则（如高一A级 18:45–18:55）属既有业务数据，未在代码中擅自改动，需级长在后台调整。
- 波形常驻：全屏激励台左侧主界面 meters 下方新增常驻「实时声压波形」卡片（canvas），打开即持续刷新，无需展开调试面板；调试面板保留演示/增益/判定参数/战报/事件流。
- 遥测轮询常驻：`setInterval(pollTelemetry,1000)` 驱动主波形与 dB 数值；波形绘制抽成通用函数，主界面与面板共用。
- 验证：`tsc` 0 错误、`vite build` 成功、内联 JS 语法与 DOM id 校验通过、asar 核验常驻波形标记齐全；web assets 已清理同步（99 文件，index 引用更新到新 hash）。
- 交付：`客户端安装包/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `6967921b13cb038c3650c82bbfac5890`。

## 1.1.4 — 2026-12-16 18:40

全屏激励台恢复原型里的「实时声压」调试元素，做成默认收起的调试面板，不影响学生观看与排行。

- 面板入口：激励台左下角「调试面板」按钮或按 D 键展开/收起；展开后含实时声压波形(canvas)、dB 数值、状态、达标持续、演示模式、增益滑块、判定参数、今日战报、最近达标事件流。
- 数据层：`reading.js` 新增数值级遥测层 `getTelemetry()`——波形历史/战报/事件流全部只含 dB 数字与聚合字段，绝不接触、缓存、上传任何音频样本；今日战报从服务端 `reading_daily` 读取，离线降级为会话数据。
- 演示模式：独立影子引擎合成声压曲线驱动波形与视觉反馈，**不写 reading_events、不产生真实上报**（隔离冒烟验证 POST=0），仅用于无麦克风时调试演示；真实达标仍只在读书时段由麦克风采集。
- 增益：0.5×–2.5× 可调，默认 1×（不改变既有 90dB 校准口径）。
- IPC：`stageApi` 新增 `getTelemetry` / `toggleDemo` / `setGain`，均为数值级，无音频采集接口。
- 验证：`node --check` 三文件通过、内联 JS 语法与 DOM id 校验通过、隔离冒烟（演示驱动波形/状态/事件流、真实上报为 0、参数正确）通过；`@electron/asar` 核验 asar 内 12 项新增标记齐全。
- 交付：`客户端源码/dist/教师喊话系统客户端 Setup 1.0.0.exe`，MD5 `b791fb478d47bb818cbf272509332f20`；便携版同为新版。旧包被占用无法覆盖时请以 Setup 为准，先退出旧客户端再安装。

## 排障记录 — 接了麦克风没反应（2026-12-16 18:30）

- 现象：装了新包、读书时段内也自动弹窗，但接了麦克风喊话没有任何奖励/动画反应。
- 根因：分贝校准值错误。引擎判定 `相对分贝 = dBFS + readingCal`，旧默认/旧配置 `readingCal=34`，而麦克风 dBFS 典型在 -30~-5，换算后最高约 29，永远达不到阈值 60 —— 状态机恒停 IDLE。实测 cal=34 时 peak=14，cal=90 时 peak=65 可正常触发。
- 修复：`reading.js` 的 `calibration()` 改为默认 90，且 `readingCal<40`（旧占位值）自动纠正为 90；`main.js` 默认值同步改为 90。用户无需手填，新包自动生效。
- 验证：以旧配置 cal=34 跑引擎——自动纠正后 peak=65、状态 IDLE→WARMING→REWARD→COOLDOWN、经白名单上报 9 字段且无音频数据。
- 即时可用（免重装）：把一体机 `teacher-shout-client-config.json` 中 `readingCal` 改为 90 并重启客户端，当前 18:06 版即可工作（18:06 版引擎会读取该配置值）。
- 交付：`Setup 1.0.0.exe` 已更新为含修复版本，MD5 `edc895e2b3e349d0341713f24d0c7f6c`。便携版文件被运行进程占用未覆盖，请以 Setup 为准。
- 注意：规则 `hold_seconds=120`（级长后台设置）表示需持续达标 2 分钟才奖励；若想更快看到反馈，级长可把该值调小。

## 排障记录 — 客户端读书窗口未弹出（2026-12-16 18:22）

- 现象：规则时段已生效、服务端判定正常，但一体机客户端不弹全屏激励台。
- 排查结论：服务端完全正常——`reading_rules` 命中高一A级工作日 18:22–18:30、`autoStage=true`；教室「1111」年级为高一A级；`effective?grade=高一A级` 返回 `inWindow=true`；客户端 18:22:10 仍在发心跳。
- 根因：一体机运行的是 **17:34 的旧便携版**（Temp 自解压目录 `app.asar` mtime 17:34，无 `ensureReadingGrade` / 教室年级自动识别逻辑）。旧包 `readingGrade` 为空时按空年级取到全校兜底规则（无时段），因此永不弹窗。含修复的新包在 18:05 已构建，但用户未安装。
- 验证：用真实服务端地址 + 真实教室 ID 跑新引擎链路——自动识别年级「高一A级」、命中时段「周一二三四五 18:22–18:30」、`autoActive=true`、`stageOpen=true`，PASS。
- 交付：`客户端安装包/教师喊话系统客户端 1.0.0-读书时段-修复版.exe`（MD5 `11275bcefab4d856bca7f9ba3fd0db56`）；Setup 安装包同为新版（MD5 `72c19dc369a6c09dfd2b402e3bb768a4`）。
- 待用户操作：旧便携版正在运行、文件被占用无法覆盖；需先完全退出旧客户端进程，再用新包安装/启动。旧 `readingGrade` 为空无需手填，新包会自动按教室识别年级。

## 1.0.0 — 2026-12-16

首次集成「读书声激励与数据看板」到喊话系统（独立副本，原项目未改动）。

- 服务端：新增三张读书声指标表 + REST 写入校验/读取脱敏 + `/api/reading/*` 隐私接口 + 365 天定时清理 + 可回滚开关。
- 前端：新增规则设置页、数据看板页、类型与 store 数据层、权限项、路由与菜单入口。
- 客户端：新增采集窗、状态机引擎、奖励动画窗、隐私模块与主界面/托盘开关。
- 隐私合规：客户端白名单上报 + 服务端落库校验双防线；P3=365 天、P4=默认鉴权审计口径；P1/P2 待校方确认。
- 验证：服务端冒烟、tsc 0 错误、vite build、浏览器 12/12、客户端闭环单测、asar 12 项标记、安装包 md5 一致。

## 1.1.0 — 2026-12-16

新增读书时段与全屏激励台，规则改由各年级级长制定。

- 规则：年级级长仅能维护本年级规则；全校默认规则只读；服务端按身份头做作用域校验。
- 时段：`reading_rules.time_windows` 支持一周多时段、起止时间、自动开窗开关；新增 `/api/reading/effective`。
- 客户端：时段内自动打开全屏激励台并采集，结束/退出自动释放麦克风；新增 `reading-stage.html` 与 IPC 桥。
- 排行：激励台与 Web 看板新增本年级各班日/周/月排行；新增 `/api/reading/rankings`；口径为次数→时长→班名。
- 验证：服务端权限/时段/排行冒烟通过；tsc 0 错误、vite build 成功；客户端自动开窗与奖励闭环通过；客户端重新打包、asar 标记与安装包 md5 校验通过。

## 1.1.3 — 2026-12-16

【紧急修复】规则鉴权越界导致全站无法发送消息。

- 根因：1.1.2 收窄规则权限时，`POST /rest/v1/*` 分支中的 `rejectRuleScope(incoming)` 漏加 `table === 'reading_rules'` 前置判断（PATCH/DELETE 分支已有）。因普通表写入时 `rulePrincipal` 为 `null`，所有 POST 均被误判越权返回 403「读书规则仅年级级长可维护」，导致消息、作业、文件、公告全部无法发送。
- 修复：POST 分支的鉴权调用补齐 `table === 'reading_rules'` 守卫，仅读书规则写入校验年级级长作用域。
- 验证：隔离环境与正式 8080 服务双向确认——消息/作业/公告 POST 恢复 201、消息实时广播 INSERT 正常；读书规则权限仍为级长本年级 201、跨年级/管理员/无身份 403。已用修复后代码重启正式 8080 服务。
- 影响范围：仅服务端；前端与客户端无需改动，安装包无需重打。

## 1.1.2 — 2026-12-16

修复规则配置权限与保存问题，明确为「仅年级级长控制」。

- 权限：规则配置仅 `grade_leader` 且已绑定 `managedGrade`；管理员后台与教师后台均不再显示规则入口，服务端对管理员写入返回 403。
- 修复：级长不再依赖 `manage_reading_rules` 权限勾选；单校模式 `school_id` 为空也可保存；局部启停 PATCH 不再因缺少年级字段被误拒。
- 页面：新增规则默认锁定本级并预置一个读书时段；未绑定年级时给出明确提示；权限配置页移除已废弃的规则勾选项。
- 弹窗：作用域与年级按当前级长强制渲染/落库，旧草稿状态也不会写成全校规则；修复弹窗位于 `IndustrialShell` 外导致 CSS 变量失效、文字继承深色而看不清的问题，并显式提高标签/输入框对比度。
- 验证：服务端隔离冒烟（201/200/403 全口径）、tsc 0 错误、vite build 成功并同步 `web/assets`。

## 1.1.3 — 2026-12-16

修复一体机客户端未自动弹出读书窗口。

- 根因：客户端 `config.json` 未填写 `readingGrade`，时段接口按空年级取到全校兜底规则（无读书时段），因此不自动开窗。
- 客户端：未配置年级时按已绑定教室的 `grade` 自动识别并请求本年级规则，识别失败才降级到全校兜底；无需每台一体机手工填写年级。
- 验证：模拟“教室年级=高一A级 + 当前命中周三 18:00–18:30”，自动识别、自动开窗与采集闭环 PASS；重新打包并确认 `app.asar` 含自动识别逻辑。
- 安装包：Setup 已同步，MD5 `72c19dc369a6c09dfd2b402e3bb768a4`。
