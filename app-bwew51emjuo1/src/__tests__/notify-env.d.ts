// 仅用于 repro-notify-render.test.tsx：该测试在 node/jsdom 环境读取并执行
// electron-client/renderer/notify.html，需引用 node 内建模块与 jsdom，
// 这些依赖无类型声明，此处补充环境声明以满足 tsgo 类型检查。
declare module 'jsdom';
declare module 'node:fs';
declare module 'node:path';
declare const __dirname: string;
