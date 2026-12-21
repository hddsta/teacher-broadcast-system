/**
 * Electron 主进程 —— 教师喊话系统客户端（教室一体机桌面端）
 * 后端通信基于 Supabase Realtime（postgres_changes），替代原 WebSocket 方案
 */
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, dialog } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');
const Store = require('electron-store');
const AutoLaunch = require('auto-launch');
const winston = require('winston');

// ─── 日志 ──────────────────────────────────────────
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, level, message }) => `[${timestamp}] [${level.toUpperCase()}] ${message}`)
  ),
  transports: [
    new winston.transports.File({
      filename: path.join(app.getPath('userData'), 'logs', 'client.log'),
      maxsize: 5 * 1024 * 1024,
      maxFiles: 3,
    }),
    new winston.transports.Console(),
  ],
});

// ─── Supabase 默认端点（可被用户在高级配置中覆盖）─────
const DEFAULT_SUPABASE_URL  = 'https://backend.appmiaoda.com/projects/supabase318319093683892224';
const DEFAULT_SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoyMDk1MzIwMzg2LCJpc3MiOiJzdXBhYmFzZSIsInJvbGUiOiJhbm9uIiwic3ViIjoiYW5vbiJ9.P1RFxJr3H7UKLSIdQD7_jNXT2-qeCi4T2RIM3VUuWx8';

// ─── 持久化存储 ────────────────────────────────────
const store = new Store({
  defaults: {
    deviceToken:   '',
    classroomId:   '',
    classroomName: '',
    supabaseUrl:   DEFAULT_SUPABASE_URL,
    supabaseAnon:  DEFAULT_SUPABASE_ANON,
    notifyDurationNormal:   8000,
    notifyDurationUrgent:  15000,
    notifyDurationCritical: 0,   // 0 = 手动关闭
    // 弹窗样式配置
    notifyBgColor:   'dark',     // dark | blue | green | custom
    notifyBgCustom:  '#0f172a',  // 自定义背景色（十六进制）
    notifyFontSize:  'medium',   // small | medium | large | xlarge
    notifyPosition:  'bottom-right', // bottom-right | top-right | bottom-left | top-left | center
    // 启动
    autoLaunch: true,            // 开机启动（Windows 开机后自动运行客户端）
  },
});

// ─── 全局变量 ──────────────────────────────────────
let mainWindow      = null;
let notifyWindow    = null;
let tray            = null;
let supabase        = null;
let realtimeChannel = null;
let heartbeatTimer  = null;
let isQuitting      = false;
let offlineReported = false;  // 退出前仅上报一次离线，防止 before-quit 重复触发
const shownMsgIds   = new Set();  // 去重：防止同一消息重复弹窗

// ─── 开机自启 ──────────────────────────────────────
const autoLauncher = new AutoLaunch({ name: '教师喊话系统客户端', path: app.getPath('exe') });

// 按本地配置应用开机自启（默认开启），可在客户端设置中勾选/取消
async function applyAutoLaunch(enabled) {
  try {
    if (enabled) await autoLauncher.enable();
    else await autoLauncher.disable();
    logger.info('开机自启已' + (enabled ? '开启' : '关闭'));
    return true;
  } catch (err) {
    logger.warn('开机自启设置失败: ' + err.message);
    return false;
  }
}

// 清理旧版本以「教室一体机」名义写入的自启项，避免改名后注册表中出现重复自启
try {
  const legacyLauncher = new AutoLaunch({ name: '教室一体机', path: app.getPath('exe') });
  legacyLauncher.isEnabled()
    .then(on => { if (on) return legacyLauncher.disable(); })
    .catch(() => {});
} catch (e) { /* 清理失败不影响主流程 */ }

// ─── 单实例锁 ──────────────────────────────────────
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); process.exit(0); }
app.on('second-instance', () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } });

// ─── 应用就绪 ──────────────────────────────────────
app.whenReady().then(async () => {
  logger.info('应用启动');
  // 启动时按本地配置应用开机自启（默认开启）
  applyAutoLaunch(store.get('autoLaunch') !== false);
  createMainWindow();
  createTray();
  setupIPC();
  setupAutoUpdater();
  // 初始化 Supabase
  await initSupabase();
  // 已有令牌则直接连接
  if (store.get('deviceToken')) {
    await connectRealtime();
    startHeartbeat();
  }
});

app.on('window-all-closed', e => { e.preventDefault(); }); // 不退出，仅隐藏到托盘
app.on('before-quit', async (e) => {
  if (offlineReported) return;              // 已上报过，放行退出
  isQuitting = true;
  if (store.get('classroomId')) {
    // 正常退出：立即上报离线，避免后台等待心跳超时才判定离线
    offlineReported = true;
    e.preventDefault();
    clearInterval(heartbeatTimer);
    await markClassroomOffline();
    app.quit();
  }
});

// ─── 主窗口 ────────────────────────────────────────
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 900, height: 640, minWidth: 720, minHeight: 480,
    show: false, icon: getIcon(), title: '教师喊话系统客户端',
    webPreferences: {
      nodeIntegration: false, contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', e => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
      if (!store.get('_trayHintShown')) {
        tray && tray.displayBalloon &&
          tray.displayBalloon({ title: '教师喊话系统客户端', content: '程序已最小化到系统托盘，仍在后台运行。' });
        store.set('_trayHintShown', true);
      }
    }
  });
}

// ─── 系统托盘 ──────────────────────────────────────
function createTray() {
  tray = new Tray(getIcon());
  tray.setToolTip('教师喊话系统客户端');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '显示主界面', click: () => { mainWindow.show(); mainWindow.focus(); } },
    { type: 'separator' },
    { label: '检查更新', click: () => autoUpdater.checkForUpdatesAndNotify() },
    { type: 'separator' },
    { label: '退出程序', click: () => { isQuitting = true; app.quit(); } },
  ]));
  tray.on('double-click', () => { mainWindow.show(); mainWindow.focus(); });
}

// ─── 初始化 Supabase 客户端 ────────────────────────
async function initSupabase() {
  // Supabase JS v2 在 Node.js 中需要 WebSocket polyfill
  const WS = require('ws');
  if (!global.WebSocket) global.WebSocket = WS;

  const { createClient } = require('@supabase/supabase-js');
  const url  = store.get('supabaseUrl')  || DEFAULT_SUPABASE_URL;
  const anon = store.get('supabaseAnon') || DEFAULT_SUPABASE_ANON;

  supabase = createClient(url, anon, {
    auth:     { persistSession: false },
    realtime: { params: { eventsPerSecond: 10 } },
  });
  logger.info('Supabase 客户端已初始化，URL: ' + url);
}

// ─── 验证设备令牌 ──────────────────────────────────
async function verifyToken(token) {
  if (!supabase) await initSupabase();
  try {
    const { data, error } = await supabase
      .from('classrooms')
      .select('id, name, device_token')
      .eq('device_token', token)
      .maybeSingle();
    if (error) { logger.error('验证令牌失败: ' + error.message); return null; }
    return data;
  } catch (e) {
    logger.error('验证令牌异常: ' + e.message);
    return null;
  }
}

// ─── 连接 Supabase Realtime ────────────────────────
async function connectRealtime() {
  if (!supabase) { logger.warn('Supabase 未初始化'); return; }
  const classroomId = store.get('classroomId');
  if (!classroomId) { logger.warn('未配置 classroomId，Realtime 未连接'); return; }

  // 断开旧频道
  if (realtimeChannel) {
    await supabase.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }

  logger.info(`连接 Supabase Realtime，教室ID: ${classroomId}`);

  realtimeChannel = supabase
    .channel(`electron-classroom-${classroomId}`)
    // 监听新消息 INSERT
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
      const msg = payload.new;
      const classroomIds = parseTextArray(msg.classroom_ids);
      if (!classroomIds.includes(classroomId)) return;
      if (msg.status !== 'sent') return;
      if (msg.deleted_at) return;   // 已软删除（移入回收站）的消息不展示，与 Web 端保持一致
      if (shownMsgIds.has(msg.id)) return;
      shownMsgIds.add(msg.id);
      logger.info(`新消息 id=${msg.id} priority=${msg.priority}`);
      handleNewMessage(msg, classroomId);
    })
    // 监听消息 UPDATE（定时消息 pending→sent 提升 + 消息撤回）
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, payload => {
      const msg = payload.new;
      const classroomIds = parseTextArray(msg.classroom_ids);
      if (!classroomIds.includes(classroomId)) return;

      if (msg.deleted_at) {
        // 消息被软删除（移入回收站）：若已展示则撤回通知，与 Web 端删除行为保持一致
        logger.info(`消息被删除(回收站) id=${msg.id}`);
        handleRecall(msg.id);
        return;
      }

      if (msg.status === 'sent') {
        // 定时消息被 Edge Function 提升为 sent，或普通消息状态修正
        if (shownMsgIds.has(msg.id)) return;   // 已处理过（INSERT 时已处理）
        shownMsgIds.add(msg.id);
        logger.info(`定时/提升消息 UPDATE→sent id=${msg.id} priority=${msg.priority}`);
        handleNewMessage(msg, classroomId);
      } else if (msg.status === 'recalled') {
        logger.info(`消息撤回 id=${msg.id}`);
        handleRecall(msg.id);
      }
    })
    // 监听新公告 INSERT
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'announcements' }, payload => {
      const a = payload.new;
      if (a.status !== 'published') return;
      const key = 'anno_' + a.id;
      if (shownMsgIds.has(key)) return;
      shownMsgIds.add(key);
      logger.info(`系统公告 INSERT: ${a.title}`);
      handleAnnouncement(a);
    })
    // 监听公告发布状态 UPDATE
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'announcements' }, payload => {
      const a = payload.new;
      if (a.status !== 'published') return;
      const key = 'anno_pub_' + a.id;
      if (shownMsgIds.has(key)) return;
      shownMsgIds.add(key);
      handleAnnouncement(a);
    })
    // 监听远程命令
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'remote_commands' }, payload => {
      const cmd = payload.new;
      if (cmd.classroom_id !== classroomId) return;
      if (cmd.status !== 'pending') return;
      logger.info(`远程命令: ${cmd.command}`);
      handleRemoteCommand(cmd);
    })
    .subscribe(async status => {
      logger.info(`Realtime 状态: ${status}`);
      const connected = status === 'SUBSCRIBED';
      mainWindow && mainWindow.webContents.send('connection-status', connected ? 'connected' : 'connecting');
      // Realtime 连接成功后立即拉取历史消息
      if (connected) await loadHistoryMessages(classroomId);
    });
}

// ─── 新消息处理 ────────────────────────────────────
async function handleNewMessage(msg, classroomId) {
  sendReadReceipt(msg.id, classroomId);
  const notifData = {
    type:       'message',
    id:         msg.id,
    title:      `📢 ${msg.sender_name || '教师通知'}`,
    senderName: msg.sender_name || '教师通知',
    content:    msg.content,
    priority:   msg.priority || 'normal',
    mediaUrl:   msg.media_url,
    mediaType:  msg.type,
    sentAt:     msg.sent_at || msg.created_at,
  };

  // 弹窗通知
  showNotification(notifData);

  // 在主窗口追加消息到历史列表（不在此处播报 TTS）
  // TTS 统一由 notify.html 的 render() 在弹窗展示时播报，保证声音与弹窗同步
  if (mainWindow && !mainWindow.isDestroyed()) {
    const script = `
      (function() {
        try {
          var m = ${JSON.stringify(notifData)};
          if (typeof addMessage === 'function') addMessage(m);
        } catch(e) { console.error('handleNewMessage inject error', e); }
      })();
    `;
    mainWindow.webContents.executeJavaScript(script).catch(e =>
      logger.warn('executeJavaScript 失败: ' + e.message));
  }
}

// ─── 系统公告处理 ──────────────────────────────────
function handleAnnouncement(a) {
  showNotification({
    type:     'announcement',
    id:       'anno_' + a.id,
    title:    `📣 系统公告：${a.title}`,
    content:  a.content,
    priority: 'urgent',
  });
}

// ─── 消息撤回 ──────────────────────────────────────
function handleRecall(msgId) {
  // 弹窗
  if (notifyWindow && !notifyWindow.isDestroyed()) {
    notifyWindow.webContents.send('recall', msgId);
  }
  // 主窗口：直接执行，不依赖 ipcRenderer 监听器
  if (mainWindow && !mainWindow.isDestroyed()) {
    const script = `
      (function() {
        try { if (typeof recallMessage === 'function') recallMessage(${JSON.stringify(msgId)}); }
        catch(e) { console.error('recall inject error', e); }
      })();
    `;
    mainWindow.webContents.executeJavaScript(script).catch(() => {});
  }
}

// ─── 远程命令处理 ──────────────────────────────────
async function handleRemoteCommand(cmd) {
  try {
    await supabase.from('remote_commands').update({ status: 'success' }).eq('id', cmd.id);
  } catch (e) {
    logger.warn('回报命令状态失败: ' + e.message);
  }
  switch (cmd.command) {
    case 'restart':
      logger.info('执行远程重启...');
      setTimeout(() => { app.relaunch(); app.quit(); }, 1000);
      break;
    case 'update':
      logger.info('收到远程更新指令，检查更新...');
      autoUpdater.checkForUpdatesAndNotify();
      break;
    default:
      logger.warn(`未知命令: ${cmd.command}`);
  }
}

// ─── 已读回执 ──────────────────────────────────────
async function sendReadReceipt(msgId, classroomId) {
  if (!supabase) return;
  try {
    const { data } = await supabase.from('messages').select('read_by').eq('id', msgId).maybeSingle();
    if (!data) return;
    const existing = Array.isArray(data.read_by) ? data.read_by : [];
    if (existing.includes(classroomId)) return;
    await supabase.from('messages').update({ read_by: [...existing, classroomId] }).eq('id', msgId);
    logger.info(`已读回执已上报: msgId=${msgId}`);
  } catch (e) {
    logger.warn('已读回执失败: ' + e.message);
  }
}

// ─── 心跳（更新 classrooms.last_heartbeat / is_online）─
function startHeartbeat() {
  const tick = async () => {
    if (!supabase) return;
    const classroomId = store.get('classroomId');
    if (!classroomId) return;
    try {
      await supabase.from('classrooms')
        .update({ is_online: true, last_heartbeat: new Date().toISOString() })
        .eq('id', classroomId);
    } catch (e) {
      logger.warn('心跳失败: ' + e.message);
    }
  };
  tick();
  heartbeatTimer = setInterval(tick, 30000);
}

// ─── 主动上报离线（解绑 / 正常退出时立即置离线，无需等待心跳超时）──────
async function markClassroomOffline() {
  if (!supabase) return;
  const classroomId = store.get('classroomId');
  if (!classroomId) return;
  try {
    await supabase.from('classrooms').update({ is_online: false }).eq('id', classroomId);
    logger.info('已上报离线: ' + classroomId);
  } catch (e) {
    logger.warn('上报离线失败: ' + e.message);
  }
}

// ─── 通知弹窗 ──────────────────────────────────────
function showNotification(opts) {
  if (notifyWindow && !notifyWindow.isDestroyed()) notifyWindow.close();

  const primaryDisplay = require('electron').screen.getPrimaryDisplay();
  const priority = opts.priority || 'normal';
  // urgent（紧急）和 critical（特急）都全屏展示
  const isFullscreen = priority === 'urgent' || priority === 'critical';

  // 全屏用 bounds（含任务栏完整尺寸）；普通用 workAreaSize
  const workArea   = primaryDisplay.workAreaSize;
  const fullBounds = primaryDisplay.bounds;

  const winW = isFullscreen ? fullBounds.width  : Math.min(640, workArea.width);
  const winH = isFullscreen ? fullBounds.height : Math.min(420, workArea.height);

  // 弹窗位置
  let winX = fullBounds.x, winY = fullBounds.y;
  if (!isFullscreen) {
    const position = store.get('notifyPosition') || 'bottom-right';
    const margin = 20;
    const { width, height } = workArea;
    switch (position) {
      case 'top-right':   winX = fullBounds.x + width - winW - margin;  winY = fullBounds.y + margin; break;
      case 'bottom-left': winX = fullBounds.x + margin;                  winY = fullBounds.y + height - winH - margin; break;
      case 'top-left':    winX = fullBounds.x + margin;                  winY = fullBounds.y + margin; break;
      case 'center':      winX = fullBounds.x + Math.round((width - winW) / 2); winY = fullBounds.y + Math.round((height - winH) / 2); break;
      default:            winX = fullBounds.x + width - winW - margin;  winY = fullBounds.y + height - winH - margin; // bottom-right
    }
  }

  // 构建通知数据（含样式 + 时长），通过 URL 参数传递给渲染页面
  // 避免 IPC send 的异步延迟，确保内容、TTS、弹窗三者严格同步
  const durations = {
    critical: store.get('notifyDurationCritical'),
    urgent:   store.get('notifyDurationUrgent'),
    normal:   store.get('notifyDurationNormal'),
  };
  const duration = durations[priority] ?? 8000;
  const payload = {
    ...opts,
    duration,
    style: {
      bgColor:  store.get('notifyBgColor'),
      bgCustom: store.get('notifyBgCustom'),
      fontSize: store.get('notifyFontSize'),
    },
  };
  const htmlPath  = path.join(__dirname, '../renderer/notify.html');
  const notifyUrl = `file://${htmlPath}?data=${encodeURIComponent(JSON.stringify(payload))}`;

  notifyWindow = new BrowserWindow({
    width: winW, height: winH,
    x: winX, y: winY,
    frame: false,
    // 全屏不用 Electron fullscreen（会触发 OS 过渡动画导致丢帧），
    // 改用手动 bounds 覆盖全屏 + screen-saver 层级置顶
    fullscreen: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    transparent: !isFullscreen,
    resizable: false,
    focusable: isFullscreen,
    webPreferences: {
      nodeIntegration: false, contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    show: false,
  });

  notifyWindow.loadURL(notifyUrl);

  notifyWindow.on('ready-to-show', () => {
    // 全屏：在 show 前将窗口移到正确位置并置顶
    if (isFullscreen) {
      notifyWindow.setBounds({ x: fullBounds.x, y: fullBounds.y, width: fullBounds.width, height: fullBounds.height });
      notifyWindow.setAlwaysOnTop(true, 'screen-saver');
    }
    notifyWindow.show();
    if (isFullscreen) notifyWindow.focus();

    // 窗口可见后再触发 TTS：show 前 speak() 会因窗口未获得音频焦点而被静音丢弃。
    // 通过 executeJavaScript 调用渲染页的 speak()，保证声音与可见弹窗严格同步（字幕逐字高亮）。
    if (opts.content) {
      const speakScript = `try { if (typeof speak === 'function') speak(${JSON.stringify(opts.content)}, ${JSON.stringify(priority)}); } catch (e) {}`;
      notifyWindow.webContents.executeJavaScript(speakScript).catch(() => {});
    }

    // 页面通过 URL 参数自动 render，此处仅处理超时关闭
    if (duration > 0) {
      setTimeout(() => { if (notifyWindow && !notifyWindow.isDestroyed()) notifyWindow.close(); }, duration);
    }
  });

  notifyWindow.on('closed', () => { notifyWindow = null; });
}

// ─── IPC 通信 ──────────────────────────────────────
function setupIPC() {
  // 关闭通知
  ipcMain.on('close-notify', () => {
    if (notifyWindow && !notifyWindow.isDestroyed()) notifyWindow.close();
  });

  // 获取当前配置
  ipcMain.handle('get-config', () => ({
    deviceToken:   store.get('deviceToken'),
    classroomName: store.get('classroomName'),
    classroomId:   store.get('classroomId'),
    supabaseUrl:   store.get('supabaseUrl'),
    supabaseAnon:  store.get('supabaseAnon'),
    notifyBgColor:  store.get('notifyBgColor'),
    notifyBgCustom: store.get('notifyBgCustom'),
    notifyFontSize: store.get('notifyFontSize'),
    notifyPosition: store.get('notifyPosition'),
    autoLaunch:    store.get('autoLaunch') !== false,
  }));

  // 绑定设备令牌
  ipcMain.handle('bind-token', async (_, token) => {
    if (!supabase) await initSupabase();
    const classroom = await verifyToken(token.trim());
    if (!classroom) return { success: false, message: '设备令牌无效，请联系管理员核实' };

    store.set('deviceToken',   classroom.device_token);
    store.set('classroomId',   classroom.id);
    store.set('classroomName', classroom.name);

    clearInterval(heartbeatTimer);
    shownMsgIds.clear();
    await connectRealtime();
    startHeartbeat();

    logger.info(`绑定成功: ${classroom.name} (${classroom.id})`);
    return { success: true, classroomName: classroom.name };
  });

  // 解绑设备（前端确认弹窗后直接解绑，无需输入令牌）
  ipcMain.handle('unbind', async () => {
    clearInterval(heartbeatTimer);
    await markClassroomOffline();
    if (realtimeChannel && supabase) {
      await supabase.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
    store.set('deviceToken',   '');
    store.set('classroomId',   '');
    store.set('classroomName', '');
    shownMsgIds.clear();
    mainWindow && mainWindow.webContents.send('connection-status', 'unbound');
    logger.info('设备已解绑');
    return { success: true };
  });

  // 保存高级配置（Supabase 端点 + 弹窗样式）
  ipcMain.handle('save-advanced-config', async (_, cfg) => {
    if (cfg.supabaseUrl)  store.set('supabaseUrl',  cfg.supabaseUrl.trim());
    if (cfg.supabaseAnon) store.set('supabaseAnon', cfg.supabaseAnon.trim());
    if (cfg.notifyBgColor  !== undefined) store.set('notifyBgColor',  cfg.notifyBgColor);
    if (cfg.notifyBgCustom !== undefined) store.set('notifyBgCustom', cfg.notifyBgCustom);
    if (cfg.notifyFontSize !== undefined) store.set('notifyFontSize', cfg.notifyFontSize);
    if (cfg.notifyPosition !== undefined) store.set('notifyPosition', cfg.notifyPosition);
    // 开机自启开关：应用成功才写入本地配置，失败则保持原状态并提示
    let autoLaunchError = null;
    if (cfg.autoLaunch !== undefined) {
      const ok = await applyAutoLaunch(!!cfg.autoLaunch);
      if (ok) store.set('autoLaunch', !!cfg.autoLaunch);
      else autoLaunchError = '设置开机自启失败，请检查系统权限';
    }
    supabase = null;
    await initSupabase();
    if (store.get('deviceToken')) {
      clearInterval(heartbeatTimer);
      shownMsgIds.clear();
      await connectRealtime();
      startHeartbeat();
    }
    return { success: true, autoLaunchError };
  });

  // 获取版本号
  ipcMain.handle('get-version', () => app.getVersion());

  // 手动检查更新
  ipcMain.handle('check-update', () => autoUpdater.checkForUpdatesAndNotify());

  // 获取实时连接状态
  ipcMain.handle('get-connection-status', () => ({
    bound:         !!store.get('deviceToken'),
    classroomName: store.get('classroomName'),
    classroomId:   store.get('classroomId'),
    realtimeReady: !!realtimeChannel,
  }));

  // 渲染进程主动拉取历史消息（由渲染进程在 ready 后调用，避免时序问题）
  ipcMain.handle('get-history-messages', async () => {
    const classroomId = store.get('classroomId');
    if (!supabase || !classroomId) return [];
    try {
      const { data, error } = await supabase
        .from('messages')
        .select('id, sender_name, classroom_ids, content, type, priority, status, media_url, sent_at, created_at')
        .eq('status', 'sent')
        .is('deleted_at', null)
        .order('sent_at', { ascending: false, nullsFirst: false })
        .limit(200);

      if (error) { logger.warn('get-history-messages 查询失败: ' + error.message); return []; }
      if (!data) return [];

      // 在 JS 里过滤该教室的消息（兼容 text[] 两种格式）
      const filtered = data.filter(r => parseTextArray(r.classroom_ids).includes(classroomId));

      logger.info(`get-history-messages 返回 ${filtered.length} 条`);
      return filtered.map(r => ({
        id:         r.id,
        type:       'message',
        title:      `📢 ${r.sender_name || '教师通知'}`,
        senderName: r.sender_name || '教师通知',
        content:    r.content,
        priority:   r.priority || 'normal',
        mediaUrl:   r.media_url,
        mediaType:  r.type,
        sentAt:     r.sent_at || r.created_at,
      }));
    } catch (e) {
      logger.warn('get-history-messages 异常: ' + e.message);
      return [];
    }
  });
}

// ─── 自动更新 ──────────────────────────────────────
function setupAutoUpdater() {
  autoUpdater.autoDownload       = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger             = logger;

  autoUpdater.on('update-available', info => {
    logger.info(`发现新版本: ${info.version}`);
    dialog.showMessageBox(mainWindow, {
      type: 'info', title: '发现新版本',
      message: `发现新版本 v${info.version}，是否立即更新？`,
      buttons: ['立即更新', '稍后提醒'], defaultId: 0,
    }).then(({ response }) => {
      if (response === 0) {
        autoUpdater.downloadUpdate();
        mainWindow && mainWindow.webContents.send('update-downloading');
      }
    });
  });

  autoUpdater.on('download-progress', progress => {
    const pct = Math.round(progress.percent);
    mainWindow && mainWindow.webContents.send('update-progress', pct);
    tray && tray.setToolTip(`更新中 ${pct}%`);
  });

  autoUpdater.on('update-downloaded', () => {
    logger.info('更新下载完成');
    tray && tray.setToolTip('教室一体机');
    dialog.showMessageBox(mainWindow, {
      type: 'info', title: '更新就绪',
      message: '新版本已下载完成，点击立即安装重启应用。',
      buttons: ['立即安装', '下次启动'], defaultId: 0,
    }).then(({ response }) => {
      if (response === 0) autoUpdater.quitAndInstall(false, true);
    });
  });

  autoUpdater.on('error', err => { logger.error('更新失败: ' + err.message); });

  // 启动 5 分钟后检查更新
  setTimeout(() => {
    autoUpdater.checkForUpdates().catch(e => logger.warn('更新检查失败: ' + e.message));
  }, 5 * 60 * 1000);
}

// ─── 工具：兼容 Realtime text[] 两种格式 ────────────
// Supabase Realtime 对 PostgreSQL text[] 可能返回 {a,b} 字符串格式
function parseTextArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const s = val.trim();
    if (!s || s === '{}') return [];
    return s.replace(/^\{|}$/g, '').split(',').map(v => v.replace(/^"|"$/g, '')).filter(Boolean);
  }
  return [];
}

// ─── 加载历史消息（启动/绑定后立即拉取） ──────────
async function loadHistoryMessages(classroomId) {
  if (!supabase) return;
  try {
    const { data, error } = await supabase
      .from('messages')
      .select('id, sender_name, classroom_ids, content, type, priority, status, media_url, sent_at, created_at')
      .contains('classroom_ids', [classroomId])
      .eq('status', 'sent')
      .is('deleted_at', null)
      .order('sent_at', { ascending: false, nullsFirst: false })
      .limit(50);

    if (error) { logger.warn('加载历史消息失败: ' + error.message); return; }
    if (!data || data.length === 0) return;

    const msgs = data.map(r => ({
      id:        r.id,
      type:      'message',
      title:     `📢 ${r.sender_name || '教师通知'}`,
      senderName: r.sender_name || '教师通知',
      content:   r.content,
      priority:  r.priority || 'normal',
      mediaUrl:  r.media_url,
      mediaType: r.type,
      sentAt:    r.sent_at || r.created_at,
    }));

    logger.info(`加载历史消息 ${msgs.length} 条`);
    mainWindow && mainWindow.webContents.send('history-messages', msgs);
  } catch (e) {
    logger.warn('加载历史消息异常: ' + e.message);
  }
}

// ─── 工具函数 ──────────────────────────────────────
function getIcon() {
  const iconPath = path.join(__dirname, '../assets/icon.png');
  try { return nativeImage.createFromPath(iconPath); }
  catch { return nativeImage.createEmpty(); }
}
