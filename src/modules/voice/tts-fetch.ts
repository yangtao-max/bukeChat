import { networkErrorHint } from '../../lib/network-error-hint'
import type { TtsChunkMeta, TtsDebugEntry } from './tts-types'

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

function trimDebugText(s: string, max = 600): string {
  if (s.length <= max) return s
  return `${s.slice(0, max)}…`
}

export type TtsFetchParams = {
  text: string
  chunkMeta?: TtsChunkMeta
  resolveTtsUrl: (apiPath: string) => string
  ttsApiKey: string
  ttsBase: string
  ttsModel: string
  ttsVoice: string
  ttsFormat: string
  ttsMode: 'mimo-tts' | 'openai'
  onDebug?: (entry: TtsDebugEntry) => void
}

export async function fetchTtsAudio(params: TtsFetchParams): Promise<ArrayBuffer> {
  const {
    text,
    chunkMeta,
    resolveTtsUrl,
    ttsApiKey,
    ttsBase,
    ttsModel,
    ttsVoice,
    ttsFormat,
    ttsMode,
    onDebug,
  } = params

  const t0 = performance.now()
  const extra = chunkMeta ? `分块 ${chunkMeta.index}/${chunkMeta.total}` : undefined
  const finish = (p: {
    url: string
    requestBody: unknown
    ok: boolean
    status?: number
    responseSummary?: string
    errorMessage?: string
  }) => {
    onDebug?.({
      kind: 'tts',
      method: 'POST',
      durationMs: Math.round(performance.now() - t0),
      extra,
      ...p,
    })
  }

  if (!ttsApiKey || !ttsBase) {
    finish({
      url: '(未配置 TTS)',
      requestBody: { hint: '请在侧栏或 .env 配置 TTS Base 与 Key' },
      ok: false,
      errorMessage: '未配置 TTS Base URL / API Key（侧栏「API」或 .env）。',
    })
    throw new Error('未配置 TTS Base URL / API Key（侧栏「API」或 .env）。')
  }

  if (ttsMode === 'mimo-tts') {
    const url = resolveTtsUrl('/chat/completions')
    const sendBody = {
      model: ttsModel,
      messages: [{ role: 'assistant' as const, content: text }],
    }
    const debugReq = {
      model: ttsModel,
      messages: [{ role: 'assistant', content: trimDebugText(text, 600) }],
    }
    let res: Response
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ttsApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(sendBody),
      })
    } catch (e) {
      const err = networkErrorHint(e)
      finish({
        url,
        requestBody: debugReq,
        ok: false,
        errorMessage: err.message,
      })
      throw err
    }
    if (!res.ok) {
      const errText = await res.text()
      finish({
        url,
        requestBody: debugReq,
        status: res.status,
        ok: false,
        errorMessage: errText.slice(0, 500),
      })
      throw new Error(`MiMo TTS ${res.status}: ${errText.slice(0, 280)}`)
    }
    const data = (await res.json()) as {
      choices?: { message?: { audio?: { data?: string } } }[]
    }
    const b64 = data.choices?.[0]?.message?.audio?.data
    if (!b64) {
      finish({
        url,
        requestBody: debugReq,
        status: res.status,
        ok: false,
        errorMessage: '响应中无 audio.data（需 model=mimo-v2-tts）',
      })
      throw new Error('MiMo TTS 响应中无 audio.data（需 model=mimo-v2-tts）')
    }
    const buf = base64ToArrayBuffer(b64)
    finish({
      url,
      requestBody: debugReq,
      status: res.status,
      ok: true,
      responseSummary: `解码后约 ${buf.byteLength} bytes（MiMo base64）`,
    })
    return buf
  }

  const url = resolveTtsUrl('/audio/speech')
  const sendBody = {
    model: ttsModel,
    voice: ttsVoice,
    input: text,
    response_format: ttsFormat,
  }
  const debugReq = {
    model: ttsModel,
    voice: ttsVoice,
    input: trimDebugText(text, 600),
    response_format: ttsFormat,
  }
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ttsApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(sendBody),
    })
  } catch (e) {
    const err = networkErrorHint(e)
    finish({
      url,
      requestBody: debugReq,
      ok: false,
      errorMessage: err.message,
    })
    throw err
  }
  if (!res.ok) {
    const errText = await res.text()
    finish({
      url,
      requestBody: debugReq,
      status: res.status,
      ok: false,
      errorMessage: errText.slice(0, 500),
    })
    throw new Error(`TTS API ${res.status}: ${errText.slice(0, 280)}`)
  }
  const buf = await res.arrayBuffer()
  finish({
    url,
    requestBody: debugReq,
    status: res.status,
    ok: true,
    responseSummary: `音频 ${buf.byteLength} bytes`,
  })
  return buf
}
