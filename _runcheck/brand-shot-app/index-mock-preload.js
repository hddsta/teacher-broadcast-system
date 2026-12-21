const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('clientApi', {
  getConfig: () => Promise.resolve({ serverUrl: 'http://61.146.214.126:7788', classroomName: '高一(3)班', classroomId: 'c1', token: 'x', readingEnabled: true }),
  getMessages: () => Promise.resolve([]), getFiles: () => Promise.resolve([]), getHomework: () => Promise.resolve([]),
  getReadingTelemetry: () => Promise.resolve(null), windowAction: () => Promise.resolve(),
});
contextBridge.exposeInMainWorld('ipcRenderer', { invoke: () => Promise.resolve(null), on: () => {}, send: () => {} });
