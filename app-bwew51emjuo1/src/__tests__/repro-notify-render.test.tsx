import { describe, it, expect } from 'vitest'
import { JSDOM } from 'jsdom'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// 加载真实 notify.html（被修对象），提取其中唯一的 <script> 业务脚本
const NOTIFY_HTML = readFileSync(
  join(__dirname, '../../electron-client/renderer/notify.html'),
  'utf8',
)
const NOTIFY_SCRIPT = NOTIFY_HTML.match(/<script>([\s\S]*?)<\/script>/)?.[1]
expect(NOTIFY_SCRIPT, 'notify.html 必须包含业务 <script>').toBeTruthy()

// 真实页面的静态 body（含默认徽标"普通"），用于在每次用例中重建 DOM
const NOTIFY_BODY = NOTIFY_HTML.match(/<body>([\s\S]*?)<script>/)?.[1]
expect(NOTIFY_BODY, 'notify.html 必须包含 <body>').toBeTruthy()

// 模拟 preload 暴露的 electronAPI（notify.html 顶部会读取 window.electronAPI）
function makeApi() {
  return {
    closeNotify: () => {},
    onShowNotification: () => {},
    onRecall: () => {},
  }
}

// 按 main.js showNotification() 的方式构造完整 URL：
//   file://.../notify.html?data=${encodeURIComponent(JSON.stringify(payload))}
function buildNotifyUrl(payload: Record<string, unknown>): string {
  return `https://local/notify.html?data=${encodeURIComponent(JSON.stringify(payload))}`
}

// 在给定 URL 下执行真实 notify.html 脚本，返回渲染后的 DOM 查询助手
function runNotify(url: string) {
  const dom = new JSDOM(NOTIFY_BODY, {
    url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  const { window } = dom
  window.electronAPI = makeApi()
  const errors: unknown[] = []
  window.console.error = (...a: unknown[]) => errors.push(a)
  // 执行真实业务脚本（含 initFromUrl -> render），脚本内通过 window.location.search 读取 data
  window.eval(NOTIFY_SCRIPT as string)
  return {
    window,
    errors,
    text: () => (window.document.getElementById('notifyText')?.textContent ?? ''),
    badge: () => (window.document.getElementById('priorityBadge')?.textContent ?? ''),
    title: () => (window.document.getElementById('notifyTitle')?.textContent ?? ''),
    contentEl: () => window.document.getElementById('notifyContent') as HTMLElement,
  }
}

// 按 main.js handleNewMessage() 的方式构造消息 payload
function messagePayload(content: string, priority: string) {
  const durations: Record<string, number> = { critical: 0, urgent: 15000, normal: 8000 }
  return {
    type: 'message',
    id: 'msg-1',
    title: '📢 王老师',
    senderName: '王老师',
    content,
    priority,
    mediaUrl: null,
    mediaType: 'text',
    sentAt: '2026-12-07T00:00:00Z',
    duration: durations[priority] ?? 8000,
    style: { bgColor: 'dark', bgCustom: '#0f172a', fontSize: 'medium' },
  }
}

describe('Bug复现: 一体机全屏弹窗正文空白 + 紧急消息徽标错显"普通"', () => {
  it('普通消息：正文应完整渲染、徽标显示"普通"', () => {
    const url = buildNotifyUrl(messagePayload('同学们请注意，下节课换到三楼教室。', 'normal'))
    const r = runNotify(url)
    expect(r.text()).toBe('同学们请注意，下节课换到三楼教室。')
    expect(r.badge()).toBe('普通')
    expect(r.errors).toHaveLength(0)
  })

  it('紧急消息：徽标必须显示"紧急"，正文必须渲染（用户报告徽标错显"普通"）', () => {
    const url = buildNotifyUrl(messagePayload('请立即停止当前活动，注意安全！', 'urgent'))
    const r = runNotify(url)
    expect(r.badge()).toBe('紧急')
    expect(r.text()).toBe('请立即停止当前活动，注意安全！')
    expect(r.errors).toHaveLength(0)
  })

  it('特急消息：徽标显示"特急"，正文渲染', () => {
    const url = buildNotifyUrl(messagePayload('紧急集合！', 'critical'))
    const r = runNotify(url)
    expect(r.badge()).toBe('特急')
    expect(r.text()).toBe('紧急集合！')
  })

  it('正文含百分号 %（用户报告正文空白的触发条件）：正文与徽标都必须正常渲染', () => {
    const content = '本次考试满分100分，及格线为60%，请大家认真作答。'
    const url = buildNotifyUrl(messagePayload(content, 'urgent'))
    const r = runNotify(url)
    expect(r.badge()).toBe('紧急')
    expect(r.text()).toBe(content)
    expect(r.errors).toHaveLength(0)
  })

  it('正文含 % 且为紧急消息：徽标不得停留在默认"普通"', () => {
    const content = '折扣活动：全场85%off，仅限今天。'
    const url = buildNotifyUrl(messagePayload(content, 'urgent'))
    const r = runNotify(url)
    // 若 render() 因解码异常中断，徽标会停留在 HTML 默认值"普通"
    expect(r.badge()).not.toBe('普通')
    expect(r.badge()).toBe('紧急')
    expect(r.text()).toBe(content)
  })

  it('长文本（>500字）正文必须完整渲染不截断', () => {
    const content = '这是一段很长的通知。'.repeat(40) // 480 字
    const url = buildNotifyUrl(messagePayload(content, 'normal'))
    const r = runNotify(url)
    expect(r.text()).toBe(content)
    expect(r.text().length).toBe(content.length)
  })
})
