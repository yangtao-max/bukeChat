import './style.css'

import * as PIXI from 'pixi.js'
import { getAudioContext } from 'live2d-motionsync'
import { resolveChatFetchUrl, resolveTtsFetchUrl } from './lib/api-url'
import {
  getRuntimeConfig,
  initRuntimeConfigFromEnv,
} from './lib/runtime-config'
import { appendApiDebugEntry, initApiDebugPanel } from './api-debug-panel'
import { initOpenSettingsEntry, initSettingsPanel } from './settings-ui'
import { initPipCamera } from './pip-camera'
import {
  fetchChatCompletion,
  type ChatCompletionMessage,
  type ChatRole,
} from './modules/chat'
import { mountLive2dFromPreset } from './modules/character'
import { initSpeechInput, speakChunked } from './modules/voice'
import type { LipSyncOutput } from './types/lipsync'

initRuntimeConfigFromEnv(import.meta.env)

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

window.PIXI = PIXI

type UiChatMessage = {
  role: Exclude<ChatRole, 'system'>
  content: string
}

const systemPrompt = `你是一个友好的卡通角色助手，用简短、口语化的中文回复（一两句为主），适合语音朗读。不要使用 Markdown 或列表符号。`

const history: UiChatMessage[] = []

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

let lipSyncRef: LipSyncOutput | null = null
let reloadLive2dCharacter: (() => Promise<void>) | null = null
let busy = false

async function handleUserMessage(raw: string) {
  const text = raw.trim()
  if (!text || busy || !lipSyncRef) return
  busy = true
  sendBtn.disabled = true
  appendBubble('user', text)
  history.push({ role: 'user', content: text })

  const cfg = getRuntimeConfig()
  try {
    const messages: ChatCompletionMessage[] = [
      { role: 'system', content: systemPrompt },
      ...history,
    ]
    setHint('正在思考…')
    if (!cfg.chatApiKey || !cfg.chatBase) {
      throw new Error('未配置对话 Base URL / API Key（侧栏「API」或 .env）。')
    }
    const reply = await fetchChatCompletion({
      resolveUrl: chatFetchUrl,
      apiKey: cfg.chatApiKey,
      model: cfg.chatModel,
      messages,
      onDebug: appendApiDebugEntry,
    })
    history.push({ role: 'assistant', content: reply })
    appendBubble('assistant', reply)
    await speakChunked({
      text: reply,
      lipSync: lipSyncRef,
      getAudioContext,
      ttsChunkMode: cfg.ttsChunkMode,
      ttsMaxChunkCount: cfg.ttsMaxChunkCount,
      ttsFirstChunkMaxChars: cfg.ttsFirstChunkMaxChars,
      ttsSecondChunkMaxChars: cfg.ttsSecondChunkMaxChars,
      ttsConcurrentRequests: cfg.ttsConcurrentRequests,
      ttsFillerEnabled: cfg.ttsFillerEnabled,
      ttsFetch: {
        resolveTtsUrl: ttsFetchUrl,
        ttsApiKey: cfg.ttsApiKey,
        ttsBase: cfg.ttsBase,
        ttsModel: cfg.ttsModel,
        ttsVoice: cfg.ttsVoice,
        ttsFormat: cfg.ttsFormat,
        ttsMode: cfg.ttsMode,
        onDebug: appendApiDebugEntry,
      },
      onChunk: (i, n) => {
        setHint(n > 1 ? `正在朗读 ${i}/${n}…` : '正在朗读（口型同步）…')
      },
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
      lipSyncRef = await mountLive2dFromPreset({
        stageWrap,
        setStageStatus: (t) => {
          stageStatus.textContent = t
        },
        viteEnv: import.meta.env as Record<string, string | undefined>,
        presetId: getRuntimeConfig().characterPresetId,
        envModelUrl: import.meta.env.VITE_MODEL_URL,
        envMotionsyncUrl: import.meta.env.VITE_MOTIONSYNC_URL,
      })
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
    lipSyncRef = await mountLive2dFromPreset({
      stageWrap,
      setStageStatus: (t) => {
        stageStatus.textContent = t
      },
      viteEnv: import.meta.env as Record<string, string | undefined>,
      presetId: getRuntimeConfig().characterPresetId,
      envModelUrl: import.meta.env.VITE_MODEL_URL,
      envMotionsyncUrl: import.meta.env.VITE_MOTIONSYNC_URL,
    })
    appendBubble('assistant', '你好呀，跟我打个招呼吧。')
    speechHandle = initSpeechInput({
      micBtn,
      inputEl,
      setHint,
      isBusy: () => busy,
      dev: import.meta.env.DEV,
      devProxy: DEV_USE_PROXY,
      getSpeechConfig: () => {
        const c = getRuntimeConfig()
        return {
          speechInputMode: c.speechInputMode,
          speechLang: c.speechLang,
          dashscopeApiKey: c.dashscopeApiKey,
          chatApiKey: c.chatApiKey,
          dashscopeBase: c.dashscopeBase,
          dashscopeAudioModel: c.dashscopeAudioModel,
        }
      },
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
