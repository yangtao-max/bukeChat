import { resolveDashscopeFetchUrl } from '../../lib/api-url'

const TRANSCRIBE_PROMPT =
  '请把这段语音转写成文本：只输出你听到的内容本身，使用与说话一致的语言；不要翻译、不要解释、不要前缀说明。'

export function extractMultimodalAssistantText(data: unknown): string {
  const d = data as {
    output?: { choices?: { message?: { content?: unknown } }[] }
  }
  const content = d.output?.choices?.[0]?.message?.content
  if (content == null) return ''
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    return content
      .map((c) => {
        if (c && typeof c === 'object' && 'text' in c) {
          return String((c as { text?: string }).text ?? '')
        }
        return ''
      })
      .join('')
      .trim()
  }
  return ''
}

export async function transcribeAudioWithDashscope(options: {
  audioBlob: Blob
  apiKey: string
  dashscopeBase: string
  model: string
  dev: boolean
  devProxy: boolean
}): Promise<string> {
  const { audioBlob, apiKey, dashscopeBase, model, dev, devProxy } = options
  if (!apiKey.trim()) {
    throw new Error('未配置百炼 API Key（可填「百炼 Key」或复用对话 Key）。')
  }
  const base = dashscopeBase.replace(/\/$/, '')
  if (!base) {
    throw new Error('未配置 DashScope 根地址（默认 https://dashscope.aliyuncs.com）。')
  }

  const buf = await audioBlob.arrayBuffer()
  let binary = ''
  const bytes = new Uint8Array(buf)
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  const b64 = btoa(binary)
  const dataUrl = `data:;base64,${b64}`

  const url = resolveDashscopeFetchUrl({
    dashscopeBase: base,
    dev,
    devProxy,
  })

  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        input: {
          messages: [
            {
              role: 'user',
              content: [{ audio: dataUrl }, { text: TRANSCRIBE_PROMPT }],
            },
          ],
        },
      }),
    })
  } catch (e) {
    if (e instanceof TypeError && String(e.message).includes('fetch')) {
      throw new Error(
        '请求百炼失败（多为跨域）。开发时请把 VITE_DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com 写入 .env 并重启 npm run dev。',
      )
    }
    throw e
  }

  const text = await res.text()
  let json: unknown
  try {
    json = JSON.parse(text) as unknown
  } catch {
    throw new Error(`百炼返回非 JSON（${res.status}）：${text.slice(0, 200)}`)
  }

  if (!res.ok) {
    const err = json as { message?: string; code?: string }
    throw new Error(
      `百炼多模态 ${res.status}: ${err.message ?? err.code ?? text.slice(0, 280)}`,
    )
  }

  const out = extractMultimodalAssistantText(json)
  if (!out) throw new Error('百炼未返回可解析的文本，请检查音频模型是否支持当前格式。')
  return out
}
