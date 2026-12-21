# 欢迎使用你的秒哒应用代码包
秒哒应用链接
    URL:https://www.miaoda.cn/projects/app-bwew51emjuo1

# 教室一体机桌面客户端

基于 **Electron 28** 构建的一体机桌面客户端，配套教师喊话系统 Web 端使用。  
后端通信已从 WebSocket 全面迁移至 **Supabase Realtime**，实现开箱即用的跨设备实时消息推送。

---

## 功能特性

| 功能 | 说明 |
|------|------|
| 开机自启动 | 借助 `auto-launch` 注册系统自启 |
| 系统托盘 | 最小化到托盘，双击还原主界面 |
| 设备令牌绑定 | 首次使用输入令牌，自动验证并绑定教室 |
| 实时消息接收 | Supabase Realtime `postgres_changes` 监听，毫秒级推送 |
| TTS 语音播报 | 利用浏览器 `speechSynthesis` 播报中文消息 |
| 通知弹窗 | 普通消息：右下角半屏；紧急/特急：全屏闪烁 |
| 消息撤回 | 主进程监听 UPDATE 事件，自动关闭对应通知窗口 |
| 已读回执 | 展示消息后自动更新 Supabase `messages.read_by` 字段 |
| 系统公告 | 管理员发布后推送至一体机全屏展示 |
| 远程重启 | 收到后台 `restart` 指令后 1 秒内重启，结果回写数据库 |
| 心跳保活 | 每 30 秒更新 `classrooms.is_online` 和 `last_heartbeat` |
| 自动更新 | 基于 `electron-updater`，下载完成后提示安装 |
| 高级配置 | 支持自定义 Supabase URL/Anon Key（私有部署场景） |

---

## 目录结构

```
electron-client/
├── src/
│   ├── main.js          # 主进程（Supabase 初始化、Realtime 订阅、IPC）
│   └── preload.js       # 预加载脚本（contextBridge）
├── renderer/
│   ├── index.html       # 主界面（令牌绑定 + 消息记录）
│   └── notify.html      # 通知弹窗
├── assets/
│   ├── icon.ico         # Windows 图标
│   ├── icon.icns        # macOS 图标
│   └── icon.png         # Linux / 托盘图标
└── package.json
```

---

## 快速开始

### 1. 安装依赖

```bash
cd electron-client
npm install
```

### 2. 开发运行

```bash
npm start
```

### 3. 打包（Windows 安装包）

```bash
npm run build
```

打包产物在 `dist/` 目录，生成 `.exe` 安装程序。

---

## 使用流程

### 首次使用
1. 启动程序后，主界面显示「设备绑定」表单
2. 管理员在 Web 后台的「教室管理」中查看该教室的设备令牌
3. 将令牌粘贴至输入框，点击「🔗 绑定设备」
4. 绑定成功后自动建立 Realtime 连接，开始接收消息

### 解绑设备
点击「解绑设备」按钮，断开 Realtime 连接，清空本地配置。

### 私有部署
如需连接自有 Supabase 实例，点击「⚙️ 高级配置」修改 URL 和 Anon Key。

---

## Supabase 通信说明

客户端通过 `@supabase/supabase-js` 在 Node.js 主进程中建立 Realtime 连接，  
订阅以下数据库变更事件：

| 表 | 事件 | 说明 |
|----|------|------|
| `messages` | INSERT | 接收新消息，过滤 `classroom_ids` 包含本机 ID |
| `messages` | UPDATE | 监听撤回（`status = recalled`） |
| `announcements` | INSERT / UPDATE | 接收已发布公告 |
| `remote_commands` | INSERT | 执行远程控制指令（restart / update） |

心跳与已读回执通过 Supabase JS Client 直接 UPDATE 对应行，无需额外 HTTP 接口。

---

## 自动更新配置

在 `package.json` 的 `build.publish.url` 填写更新服务器地址：

```json
"publish": {
  "provider": "generic",
  "url": "http://YOUR_SERVER/updates/"
}
```

服务器需提供 `latest.yml`（Windows），由 `electron-builder` 打包时自动生成，  
将 `.exe` 安装包和 `latest.yml` 一并上传至该目录即可。

---

## 图标替换

替换 `assets/` 目录下的图标文件：
- `icon.ico`（256×256，Windows）
- `icon.icns`（macOS）
- `icon.png`（512×512，Linux 及托盘）

---

## 注意事项

- 需要 **Node.js 18+** 和 **npm 9+**
- Windows 打包需安装 [NSIS](https://nsis.sourceforge.io/)
- `ws` 包作为 Supabase Realtime 在 Node.js 中的 WebSocket polyfill，必须保留
- TTS 语音播报依赖操作系统内置语音引擎（Windows: Microsoft Huihui / Yaoyao）
- 默认 Supabase 端点已内置，无需额外配置即可使用
