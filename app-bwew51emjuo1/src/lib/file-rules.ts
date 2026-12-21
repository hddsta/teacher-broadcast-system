/**
 * 文件校验规则：服务端 /config.js 是唯一事实来源。
 * 这里的默认值只在配置未注入（例如开发期）时兜底，数值与 server.cjs 保持一致。
 * 校验语义必须与服务端 validateFileMeta 完全一致，避免前端放行、服务端拒绝。
 */

export interface FileRules {
  maxBytes: number;
  maxFileNameLength: number;
  allowedExtensions: string[];
  maxFilesPerSend: number;
}

const FALLBACK: FileRules = {
  maxBytes: 50 * 1024 * 1024,
  maxFileNameLength: 120,
  allowedExtensions: [
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp',
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv',
    'zip', 'rar', '7z', 'mp3', 'wav', 'm4a', 'mp4', 'webm',
  ],
  maxFilesPerSend: 1,
};

type ConfigWindow = Window & { __LOCAL_CONFIG__?: { fileRules?: Partial<FileRules> } };

export function getFileRules(): FileRules {
  if (typeof window === 'undefined') return FALLBACK;
  const injected = (window as ConfigWindow).__LOCAL_CONFIG__?.fileRules;
  if (!injected) return FALLBACK;
  return {
    maxBytes: Number(injected.maxBytes) || FALLBACK.maxBytes,
    maxFileNameLength: Number(injected.maxFileNameLength) || FALLBACK.maxFileNameLength,
    allowedExtensions: Array.isArray(injected.allowedExtensions) && injected.allowedExtensions.length
      ? injected.allowedExtensions : FALLBACK.allowedExtensions,
    maxFilesPerSend: Number(injected.maxFilesPerSend) || FALLBACK.maxFilesPerSend,
  };
}

export interface FileValidationError {
  code: string;
  message: string;
}

/** 与服务端一致的前置校验；返回 null 表示通过 */
export function validateFile(file: File): FileValidationError | null {
  const rules = getFileRules();
  const name = String(file.name || '').trim();
  if (!name) return { code: 'NO_FILE', message: '未选择文件' };
  if (name.length > rules.maxFileNameLength) {
    return { code: 'NAME_TOO_LONG', message: `文件名不能超过 ${rules.maxFileNameLength} 个字符` };
  }
  if (/[\x00-\x1f<>:"/\\|?*]/.test(name) || /(^|\/)\.\.(\/|$)/.test(name)) {
    return { code: 'NAME_INVALID', message: '文件名包含非法字符' };
  }
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  if (!ext || !rules.allowedExtensions.includes(ext)) {
    return {
      code: 'TYPE_UNSUPPORTED',
      message: `不支持的文件类型 .${ext || '?'}，允许：${rules.allowedExtensions.map(e => '.' + e).join('、')}`,
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { code: 'EMPTY_FILE', message: '文件内容为空' };
  }
  if (file.size > rules.maxBytes) {
    return { code: 'TOO_LARGE', message: `文件超过 ${Math.round(rules.maxBytes / 1024 / 1024)} MB 上限` };
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

/** 与服务端 storage key 保持一致：<时间戳>-<随机 hex>-<安全文件名> */
export function buildStorageKey(name: string): string {
  const safe = name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
  const rand = Math.random().toString(16).slice(2, 10);
  return `${Date.now()}-${rand}-${safe}`;
}
