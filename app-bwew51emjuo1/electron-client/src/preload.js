/**
 * Electron Preload Script
 * 通过 contextBridge 安全地暴露 IPC 接口给渲染进程
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // 配置读取
  getConfig: () => ipcRenderer.invoke('get-config'),

  // 设备令牌绑定 / 解绑（解绑需传入令牌验证）
  bindToken: (token) => ipcRenderer.invoke('bind-token', token),
  unbind:    (token) => ipcRenderer.invoke('unbind', token),

  // 高级配置（Supabase 端点）
  saveAdvancedConfig: (cfg) => ipcRenderer.invoke('save-advanced-config', cfg),

  // 连接状态查询
  getConnectionStatus: () => ipcRenderer.invoke('get-connection-status'),

  // 版本信息
  getVersion: () => ipcRenderer.invoke('get-version'),

  // 更新管理
  checkUpdate: () => ipcRenderer.invoke('check-update'),

  // 历史消息（渲染进程主动拉取）
  getHistoryMessages: () => ipcRenderer.invoke('get-history-messages'),

  // 通知控制
  closeNotify: () => ipcRenderer.send('close-notify'),

  // 事件监听（渲染进程订阅主进程事件）
  onConnectionStatus: (callback) => {
    ipcRenderer.on('connection-status', (_, status) => callback(status));
  },
  onShowNotification: (callback) => {
    ipcRenderer.on('show-notification', (_, data) => callback(data));
  },
  onRecall: (callback) => {
    ipcRenderer.on('recall', (_, msgId) => callback(msgId));
  },
  onTtsSpeak: (callback) => {
    ipcRenderer.on('tts-speak', (_, text) => callback(text));
  },
  onUpdateDownloading: (callback) => {
    ipcRenderer.on('update-downloading', () => callback());
  },
  onUpdateProgress: (callback) => {
    ipcRenderer.on('update-progress', (_, pct) => callback(pct));
  },
  onHistoryMessages: (callback) => {
    ipcRenderer.on('history-messages', (_, msgs) => callback(msgs));
  },

  // 取消监听
  removeAllListeners: (channel) => {
    ipcRenderer.removeAllListeners(channel);
  },
});
