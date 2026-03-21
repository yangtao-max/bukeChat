import './style.css'

import * as PIXI from 'pixi.js'
import { Live2DModel } from 'pixi-live2d-display/cubism4'
import { MotionSync, getAudioContext } from 'live2d-motionsync'
import { resolveCharacterAssetUrls } from './config/character-presets'
import { resolveChatFetchUrl, resolveTtsFetchUrl } from './lib/api-url'
import { parseLive2dViewport } from './lib/live2d-viewport'
import {
  getRuntimeConfig,
  initRuntimeConfigFromEnv,
} from './lib/runtime-config'
import { playRandomTtsFiller } from './lib/tts-filler'
import { splitTextProgressive } from './lib/tts-chunks'
import { appendApiDebugEntry, initApiDebugPanel } from './api-debug-panel'
import { initOpenSettingsEntry, initSettingsPanel } from './settings-ui'
import { initPipCamera } from './pip-camera'
import { initSpeechInput } from './speech-input'

initRuntimeConfigFromEnv(import.meta.env)

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

/** 开发模式下走 Vite 同源代理，避免浏览器跨域导致 Failed to fetch */
const DEV_USE_PROXY =
  import.meta.env.DEV && import.meta.env.VITE_DEV_PROXY !== 'false'

function chatFetchUrl(apiPath: string): string {
  const cfg = getRuntimeConfig()
  return resolveChatFetchUrl({
    apiPath,
    chatBase: cfg.chatBase,
    dev: import.meta.env.DEV,
    devProxy: DEV_USE_PROXY,
  })
}

function ttsFetchUrl(apiPath: string): string {
  const cfg = getRuntimeConfig()
  return resolveTtsFetchUrl({
    apiPath,
    chatBase: cfg.chatBase,
    ttsBase: cfg.ttsBase,
    dev: import.meta.env.DEV,
    devProxy: DEV_USE_PROXY,
  })
}

function networkErrorHint(original: unknown): Error {
  if (original instanceof TypeError && String(original.message).includes('fetch')) {
    return new Error(
      '网络请求失败（多为浏览器跨域 CORS）。请用 npm run dev 启动，勿直接打开 dist；若已用 dev 仍失败，检查 .env 与侧栏「API」里 Chat/TTS Base 是否一致并已重启 dev。',
    )
  }
  return original instanceof Error ? original : new Error(String(original))
}

window.PIXI = PIXI

type Role = 'user' | 'assistant' | 'system'

interface ChatMessage {
  role: Exclude<Role, 'system'>
  content: string
}

const systemPrompt = `你是一个友好的卡通角色助手，用简短、口语化的中文回复（一两句为主），适合语音朗读。不要使用 Markdown 或列表符号。`

const history: ChatMessage[] = []

const logEl = document.querySelector<HTMLDivElement>('#log')!
const inputEl = document.querySelector<HTMLInputElement>('#input')!
const sendBtn = document.querySelector<HTMLButtonElement>('#btn-send')!
const micBtn = document.querySelector<HTMLButtonElement>('#btn-mic')!
const hintEl = document.querySelector<HTMLParagraphElement>('#hint')!
const stageStatus = document.querySelector<HTMLParagraphElement>('#stage-status')!
const stageWrap = document.querySelector<HTMLElement>('#stage-wrap')!

let speechHandle: { reconfigure: () => void } | null = null

function setHint(text: string) {
  hintEl.textContent = text
}

function trimDebugText(s: string, max = 600): string {
  if (s.length <= max) return s
  return `${s.slice(0, max)}…`
}

function appendBubble(role: 'user' | 'assistant', content: string) {
  const wrap = document.createElement('div')
  wrap.className = `bubble ${role}`
  const roleSpan = document.createElement('span')
  roleSpan.className = 'role'
  roleSpan.textContent = role === 'user' ? '你' : '角色'
  wrap.appendChild(roleSpan)
  wrap.appendChild(document.createTextNode(content))
  logEl.appendChild(wrap)
  logEl.scrollTop = logEl.scrollHeight
}

async function chatCompletion(
  messages: { role: Role; content: string }[],
): Promise<string> {
  const cfg = getRuntimeConfig()
  if (!cfg.chatApiKey || !cfg.chatBase) {
    throw new Error('未配置对话 Base URL / API Key（侧栏「API」或 .env）。')
  }
  const url = chatFetchUrl('/chat/completions')
  const body = {
    model: cfg.chatModel,
    messages,
    temperature: 0.7,
  }
  const debugBody = {
    model: cfg.chatModel,
    temperature: 0.7,
    messages: messages.map((m) => ({
      role: m.role,
      content: trimDebugText(m.content, 800),
    })),
  }
  const t0 = performance.now()
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.chatApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch (e) {
    const err = networkErrorHint(e)
    appendApiDebugEntry({
      kind: 'llm',
      method: 'POST',
      url,
      requestBody: debugBody,
      ok: false,
      durationMs: Math.round(performance.now() - t0),
      errorMessage: err.message,
    })
    throw err
  }
  const durationMs = Math.round(performance.now() - t0)
  if (!res.ok) {
    const errText = await res.text()
    appendApiDebugEntry({
      kind: 'llm',
      method: 'POST',
      url,
      requestBody: debugBody,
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
    appendApiDebugEntry({
      kind: 'llm',
      method: 'POST',
      url,
      requestBody: debugBody,
      status: res.status,
      ok: false,
      durationMs,
      errorMessage: '模型返回为空',
    })
    throw new Error('模型返回为空')
  }
  appendApiDebugEntry({
    kind: 'llm',
    method: 'POST',
    url,
    requestBody: debugBody,
    status: res.status,
    ok: true,
    durationMs,
    responseSummary: trimDebugText(text, 1200),
  })
  return text
}

type TtsChunkMeta = { index: number; total: number }

async function fetchTtsAudio(
  text: string,
  chunkMeta?: TtsChunkMeta,
): Promise<ArrayBuffer> {
  const cfg = getRuntimeConfig()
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
    appendApiDebugEntry({
      kind: 'tts',
      method: 'POST',
      durationMs: Math.round(performance.now() - t0),
      extra,
      ...p,
    })
  }

  if (!cfg.ttsApiKey || !cfg.ttsBase) {
    finish({
      url: '(未配置 TTS)',
      requestBody: { hint: '请在侧栏或 .env 配置 TTS Base 与 Key' },
      ok: false,
      errorMessage: '未配置 TTS Base URL / API Key（侧栏「API」或 .env）。',
    })
    throw new Error('未配置 TTS Base URL / API Key（侧栏「API」或 .env）。')
  }

  if (cfg.ttsMode === 'mimo-tts') {
    const url = ttsFetchUrl('/chat/completions')
    const sendBody = {
      model: cfg.ttsModel,
      messages: [{ role: 'assistant' as const, content: text }],
    }
    const debugReq = {
      model: cfg.ttsModel,
      messages: [
        { role: 'assistant', content: trimDebugText(text, 600) },
      ],
    }
    let res: Response
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.ttsApiKey}`,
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

  const url = ttsFetchUrl('/audio/speech')
  const sendBody = {
    model: cfg.ttsModel,
    voice: cfg.ttsVoice,
    input: text,
    response_format: cfg.ttsFormat,
  }
  const debugReq = {
    model: cfg.ttsModel,
    voice: cfg.ttsVoice,
    input: trimDebugText(text, 600),
    response_format: cfg.ttsFormat,
  }
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.ttsApiKey}`,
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

/**
 * 注视点：在模型局部坐标里相对锚点偏移（锚点一般在身体中部），取面部前方再转全局坐标
 * 交给 focus，避免用画布几何中心导致 head 转向一侧（看起来斜视）。
 * Y 为身高比例（向上为正偏移量，用负的局部 Y）；X 为宽度比例（左负右正）。
 */
function envRatio(key: string, fallback: number): number {
  const v = import.meta.env[key]
  if (v === undefined || v === '') return fallback
  const n = parseFloat(String(v))
  return Number.isFinite(n) ? n : fallback
}
const FOCUS_FACE_OFFSET_Y = envRatio('VITE_LIVE2D_FOCUS_FACE_Y', 0.2)
const FOCUS_FACE_OFFSET_X = envRatio('VITE_LIVE2D_FOCUS_FACE_X', 0)

let pixiApp: PIXI.Application | null = null

/** 切换角色后必须换新 canvas：旧 WebGL 上下文已 loseContext，复用同一 DOM 极易创建渲染器失败 */
function recreateLive2dCanvas(): HTMLCanvasElement {
  const old = stageWrap.querySelector<HTMLCanvasElement>('#live2d-canvas')
  if (!old) {
    throw new Error('缺少 #live2d-canvas')
  }
  const canvas = document.createElement('canvas')
  canvas.id = 'live2d-canvas'
  canvas.setAttribute('aria-label', 'Live2D 角色')
  old.replaceWith(canvas)
  return canvas
}

async function bootLive2d(
  modelUrl: string,
  motionsyncUrl: string,
  canvas: HTMLCanvasElement,
): Promise<{ motionSync: MotionSync }> {
  if (!window.Live2DCubismCore) {
    throw new Error('未加载 Live2D Cubism Core（检查 /vendor/live2dcubismcore.min.js）')
  }

  const { width: viewW, height: viewH } = parseLive2dViewport(
    import.meta.env as Record<string, string | undefined>,
  )
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const app = new PIXI.Application({
    view: canvas,
    width: viewW,
    height: viewH,
    resolution: dpr,
    autoDensity: true,
    backgroundAlpha: 0,
    antialias: true,
  })

  try {
  const model = await Live2DModel.from(modelUrl, {
    autoInteract: false,
  })
  model.interactive = false
  model.rotation = 0
  model.skew.set(0, 0)

  model.anchor.set(0.5, 0.5)
  const scale = Math.min(
    (viewW * 0.92) / model.width,
    (viewH * 0.92) / model.height,
    1.4,
  )
  model.scale.set(scale)
  model.position.set(viewW / 2, viewH * 0.55)

  app.stage.addChild(model)

  const focusGlobal = new PIXI.Point()
  function focusForward() {
    model.rotation = 0
    model.skew.set(0, 0)
    model.toGlobal(
      new PIXI.Point(
        model.width * FOCUS_FACE_OFFSET_X,
        -model.height * FOCUS_FACE_OFFSET_Y,
      ),
      focusGlobal,
    )
    model.focus(focusGlobal.x, focusGlobal.y, true)
  }
  focusForward()

  const internal = model.internalModel
  if (!internal) throw new Error('模型未就绪（缺少 internalModel）')

  const motionSync = new MotionSync(internal)
  await motionSync.loadMotionSyncFromUrl(motionsyncUrl)

  pixiApp = app
  stageStatus.textContent = ''
  return { motionSync }
  } catch (err) {
    app.destroy(false, {
      children: true,
      texture: true,
      baseTexture: true,
    })
    throw err
  }
}

function teardownLive2d() {
  if (pixiApp) {
    pixiApp.destroy(false, {
      children: true,
      texture: true,
      baseTexture: true,
    })
    pixiApp = null
  }
  motionSyncRef = null
}

async function mountLive2dFromRuntime(): Promise<void> {
  const cfg = getRuntimeConfig()
  const { modelUrl, motionsyncUrl } = resolveCharacterAssetUrls({
    presetId: cfg.characterPresetId,
    envModelUrl: import.meta.env.VITE_MODEL_URL,
    envMotionsyncUrl: import.meta.env.VITE_MOTIONSYNC_URL,
  })
  teardownLive2d()
  const canvas = recreateLive2dCanvas()
  await new Promise<void>((r) => {
    requestAnimationFrame(() => r())
  })
  stageStatus.textContent = '正在加载 Live2D…'
  try {
    const { motionSync } = await bootLive2d(modelUrl, motionsyncUrl, canvas)
    motionSyncRef = motionSync
    stageStatus.textContent = ''
  } catch (e) {
    stageStatus.textContent = ''
    const hint =
      `未能加载：${modelUrl}。若选 Kei Basic 请先执行 npm run download-model-basic；` +
      `选 Kei Vowels Pro 请执行 npm run download-model。`
    throw e instanceof Error ? new Error(`${e.message} ${hint}`) : e
  }
}

let motionSyncRef: MotionSync | null = null
let reloadLive2dCharacter: (() => Promise<void>) | null = null
let busy = false

async function speakReply(
  text: string,
  motionSync: MotionSync,
  onChunk?: (index: number, total: number) => void,
) {
  const cfg = getRuntimeConfig()
  const chunks =
    cfg.ttsChunkMode === 'whole'
      ? [text.trim()].filter(Boolean)
      : splitTextProgressive(
          text,
          cfg.ttsMaxChunkCount,
          cfg.ttsFirstChunkMaxChars,
          cfg.ttsSecondChunkMaxChars,
        )
  if (chunks.length === 0) return
  const ctx = getAudioContext()
  if (ctx.state === 'suspended') await ctx.resume()

  const n = chunks.length
  const chunkMeta = (i: number): TtsChunkMeta => ({
    index: i + 1,
    total: n,
  })
  /** 滑动窗口：同时保持多段 TTS 在途，播当前段时后面多段已在生成/下载，减少句间干等 */
  const pipeline =
    cfg.ttsChunkMode === 'whole' ? 1 : cfg.ttsConcurrentRequests
  const inflight: Array<Promise<ArrayBuffer> | null> = Array.from(
    { length: n },
    () => null,
  )
  const ensureStarted = (idx: number) => {
    if (idx < 0 || idx >= n || inflight[idx]) return
    inflight[idx] = fetchTtsAudio(chunks[idx]!, chunkMeta(idx))
  }
  for (let j = 0; j < Math.min(pipeline, n); j++) ensureStarted(j)

  if (cfg.ttsFillerEnabled) {
    await playRandomTtsFiller(motionSync, ctx)
  }

  for (let i = 0; i < n; i++) {
    onChunk?.(i + 1, n)
    ensureStarted(i)
    const audioBytes = await inflight[i]!
    ensureStarted(i + pipeline)
    let audioBuffer: AudioBuffer
    try {
      audioBuffer = await ctx.decodeAudioData(audioBytes.slice(0))
    } catch {
      throw new Error(
        '浏览器无法解码 TTS 返回的音频（可尝试在设置中调整 TTS 模型或格式）。',
      )
    }
    motionSync.reset()
    await motionSync.play(audioBuffer)
  }
}

async function handleUserMessage(raw: string) {
  const text = raw.trim()
  if (!text || busy || !motionSyncRef) return
  busy = true
  sendBtn.disabled = true
  appendBubble('user', text)
  history.push({ role: 'user', content: text })

  try {
    const messages: { role: Role; content: string }[] = [
      { role: 'system', content: systemPrompt },
      ...history,
    ]
    setHint('正在思考…')
    const reply = await chatCompletion(messages)
    history.push({ role: 'assistant', content: reply })
    appendBubble('assistant', reply)
    await speakReply(reply, motionSyncRef, (i, n) => {
      setHint(n > 1 ? `正在朗读 ${i}/${n}…` : '正在朗读（口型同步）…')
    })
    setHint('可以说下一句话了。')
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    appendBubble('assistant', `（出错）${msg}`)
    setHint(msg)
  } finally {
    busy = false
    sendBtn.disabled = false
  }
}

sendBtn.addEventListener('click', () => {
  const t = inputEl.value
  inputEl.value = ''
  void handleUserMessage(t)
})

inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    const t = inputEl.value
    inputEl.value = ''
    void handleUserMessage(t)
  }
})

initPipCamera()
initApiDebugPanel()
initOpenSettingsEntry()
initSettingsPanel(
  () => {
    speechHandle?.reconfigure()
  },
  () => {
    void reloadLive2dCharacter?.()
  },
)

void (async () => {
  const cfg = getRuntimeConfig()
  const parts: string[] = []
  if (!cfg.chatApiKey || !cfg.chatBase) {
    parts.push('对话：请在侧栏配置 Base URL 与 API Key（或 .env）')
  }
  if (!cfg.ttsApiKey || !cfg.ttsBase) {
    parts.push('口型 TTS：请配置 TTS Base 与 Key')
  }
  if (parts.length) {
    setHint(`${parts.join('；')}。密钥仅存本机。`)
  } else {
    setHint('按住麦克风说话、松开发送；回复会通过 TTS 驱动口型。')
  }

  reloadLive2dCharacter = async () => {
    if (busy) {
      setHint('对话进行中，请稍后再切换角色。')
      return
    }
    try {
      stageStatus.textContent = '正在切换角色…'
      logEl.innerHTML = ''
      history.length = 0
      await mountLive2dFromRuntime()
      appendBubble('assistant', '已切换形象，打个招呼吧。')
      setHint('角色已切换。')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      stageStatus.textContent = `加载失败：${msg}`
      setHint(
        '若缺少资源：Kei Vowels 执行 npm run download-model；Kei Basic 执行 npm run download-model-basic。详见 README。',
      )
      console.error(e)
    }
  }

  try {
    await mountLive2dFromRuntime()
    appendBubble('assistant', '你好呀，跟我打个招呼吧。')
    speechHandle = initSpeechInput({
      micBtn,
      inputEl,
      setHint,
      isBusy: () => busy,
      dev: import.meta.env.DEV,
      devProxy: DEV_USE_PROXY,
      onFinalText: (text) => {
        void handleUserMessage(text)
      },
    })
    if (micBtn.disabled) {
      setHint(
        '当前浏览器不支持内置语音识别。请在侧栏将「输入方式」改为「阿里云百炼多模态转写」并保存，或改用键盘输入。',
      )
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    stageStatus.textContent = `加载失败：${msg}`
    setHint(
      '若尚未下载模型，在项目根目录执行：npm run download-model（需能访问 GitHub）。详见 public/models/PLACE_MODEL_HERE.txt',
    )
    console.error(e)
  }
})()
