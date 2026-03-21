import { networkErrorHint } from '../../lib/network-error-hint'
import type { ChatCompletionMessage, ChatDebugEntry } from './types'

function trimDebugText(s: string, max = 600): string {
  if (s.length <= max) return s
  return `${s.slice(0, max)}…`
}

export type FetchChatCompletionOptions = {
  resolveUrl: (apiPath: string) => string
  apiKey: string
  model: string
  messages: ChatCompletionMessage[]
  temperature?: number
  onDebug?: (entry: ChatDebugEntry) => void
}

/**
 * OpenAI 兼容 Chat Completions；不含 UI 与全局配置。
 */
export async function fetchChatCompletion(
  options: FetchChatCompletionOptions,
): Promise<string> {
  const {
    resolveUrl,
    apiKey,
    model,
    messages,
    temperature = 0.7,
    onDebug,
  } = options

  const url = resolveUrl('/chat/completions')
  const body = {
    model,
    messages,
    temperature,
  }
  const debugBody = {
    model,
    temperature,
    messages: messages.map((m) => ({
      role: m.role,
      content: trimDebugText(m.content, 800),
    })),
  }
  const t0 = performance.now()
  const emit = (partial: Omit<ChatDebugEntry, 'kind' | 'method' | 'url' | 'requestBody'>) => {
    onDebug?.({
      kind: 'llm',
      method: 'POST',
      url,
      requestBody: debugBody,
      ...partial,
    })
  }

  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch (e) {
    const err = networkErrorHint(e)
    emit({
      ok: false,
      durationMs: Math.round(performance.now() - t0),
      errorMessage: err.message,
    })
    throw err
  }
  const durationMs = Math.round(performance.now() - t0)
  if (!res.ok) {
    const errText = await res.text()
    emit({
      status: res.status,
      ok: false,
      durationMs,
      errorMessage: errText.slice(0, 500),
    })
    throw new Error(`Chat API ${res.status}: ${errText.slice(0, 280)}`)
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  const text = data.choices?.[0]?.message?.content?.trim()
  if (!text) {
    emit({
      status: res.status,
      ok: false,
      durationMs,
      errorMessage: '模型返回为空',
    })
    throw new Error('模型返回为空')
  }
  emit({
    status: res.status,
    ok: true,
    durationMs,
    responseSummary: trimDebugText(text, 1200),
  })
  return text
}
