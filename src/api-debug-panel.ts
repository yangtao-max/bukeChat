export type ApiDebugKind = 'llm' | 'tts'

export type ApiDebugPayload = {
  kind: ApiDebugKind
  method: string
  url: string
  requestBody: unknown
  status?: number
  ok: boolean
  durationMs: number
  responseSummary?: string
  errorMessage?: string
  /** 一行补充，如 TTS 分块序号 */
  extra?: string
}

let logContainer: HTMLDivElement | null = null

function esc(s: string): string {
  const d = document.createElement('div')
  d.textContent = s
  return d.innerHTML
}

function formatJson(obj: unknown, maxLen = 12000): string {
  try {
    const s = JSON.stringify(obj, null, 2)
    return s.length > maxLen ? `${s.slice(0, maxLen)}\n…（已截断）` : s
  } catch {
    return String(obj)
  }
}

function timeStr(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export function initApiDebugPanel(): void {
  const toggle = document.getElementById('btn-toggle-api-debug')
  const panel = document.getElementById('api-debug-panel')
  const clear = document.getElementById('btn-clear-api-debug')
  const el = document.getElementById('api-debug-log')
  logContainer = el instanceof HTMLDivElement ? el : null
  if (!toggle || !panel) return

  toggle.addEventListener('click', () => {
    const open = panel.hidden
    panel.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
  })

  clear?.addEventListener('click', () => {
    logContainer?.replaceChildren()
  })
}

export function appendApiDebugEntry(e: ApiDebugPayload): void {
  const container = logContainer ?? document.getElementById('api-debug-log')
  if (!(container instanceof HTMLDivElement)) return

  const article = document.createElement('article')
  article.className = `api-debug-record api-debug-record--${e.kind}`

  const head = document.createElement('header')
  head.className = 'api-debug-entry-head'

  const tag = e.kind === 'llm' ? 'LLM' : 'TTS'
  const statusPart =
    e.status !== undefined
      ? `<span class="api-debug-status ${e.ok ? 'ok' : 'err'}">${e.status}</span>`
      : e.ok
        ? '<span class="api-debug-status ok">OK</span>'
        : '<span class="api-debug-status err">—</span>'

  head.innerHTML = `
    <span class="api-debug-time">${esc(timeStr())}</span>
    <span class="api-debug-tag">${tag}</span>
    ${statusPart}
    <span class="api-debug-dur">${e.durationMs}ms</span>
    ${e.extra ? `<span class="api-debug-extra">${esc(e.extra)}</span>` : ''}
  `

  const pre = document.createElement('pre')
  pre.className = 'api-debug-pre'
  const lines: string[] = [
    `${e.method} ${e.url}`,
    '',
    '请求体（摘要，不含密钥）：',
    formatJson(e.requestBody),
    '',
  ]
  if (e.responseSummary) {
    lines.push('响应摘要：', e.responseSummary, '')
  }
  if (e.errorMessage) {
    lines.push('错误：', e.errorMessage)
  }
  pre.textContent = lines.join('\n')

  article.appendChild(head)
  article.appendChild(pre)
  container.prepend(article)

  const max = 80
  while (container.children.length > max) {
    container.removeChild(container.lastChild!)
  }
}
