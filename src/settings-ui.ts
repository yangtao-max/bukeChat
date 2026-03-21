import { CHARACTER_PRESETS } from './config/character-presets'
import { CHAT_PRESETS, SPEECH_LANG_PRESETS, TTS_PRESETS } from './config/provider-presets'
import { normalizeTtsChunkMode } from './lib/tts-chunks'
import {
  applyChatPreset,
  applyTtsPreset,
  getRuntimeConfig,
  persistCharacterPresetId,
  persistFormToStorage,
  runtimeConfigToForm,
  type SpeechInputMode,
} from './lib/runtime-config'

function el<T extends HTMLElement>(id: string): T {
  const n = document.getElementById(id)
  if (!n) throw new Error(`#${id} not found`)
  return n as T
}

function initSettingsTabs(): void {
  const tablist = document.querySelector('.settings-tablist')
  const tabs = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.settings-tab[role="tab"]'),
  )
  const panels = Array.from(
    document.querySelectorAll<HTMLElement>('.settings-tab-panel[role="tabpanel"]'),
  )
  if (!tablist || tabs.length === 0 || panels.length === 0) return

  function selectByKey(key: string) {
    tabs.forEach((tab) => {
      const on = tab.dataset.settingsTab === key
      tab.setAttribute('aria-selected', String(on))
      tab.tabIndex = on ? 0 : -1
    })
    panels.forEach((p) => {
      const on = p.dataset.settingsPanel === key
      p.hidden = !on
    })
  }

  function selectByIndex(index: number) {
    const n = tabs.length
    if (n === 0) return
    const j = ((index % n) + n) % n
    const key = tabs[j]?.dataset.settingsTab
    if (key) {
      selectByKey(key)
      tabs[j]?.focus()
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const key = tab.dataset.settingsTab
      if (key) selectByKey(key)
      tab.focus()
    })
  })

  tablist.addEventListener('keydown', (ev: Event) => {
    const e = ev as KeyboardEvent
    const current = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true')
    if (current < 0) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      selectByIndex(current + 1)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      selectByIndex(current - 1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      selectByIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      selectByIndex(tabs.length - 1)
    }
  })

  selectByKey('llm')
}

/** 顶栏入口：展开侧栏大模型设置并滚入视口 */
export function initOpenSettingsEntry(): void {
  const btn = document.getElementById('btn-open-settings')
  const panel = document.getElementById('settings-panel')
  if (!btn || !(panel instanceof HTMLDetailsElement)) return

  btn.addEventListener('click', () => {
    panel.open = true
    btn.setAttribute('aria-expanded', 'true')
    requestAnimationFrame(() => {
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      const first =
        panel.querySelector<HTMLElement>(
          '#preset-chat, #chat-base-url, summary.settings-summary',
        )
      first?.focus()
    })
  })

  panel.addEventListener('toggle', () => {
    btn.setAttribute('aria-expanded', panel.open ? 'true' : 'false')
  })

  const closeBtn = document.getElementById('btn-close-settings')
  closeBtn?.addEventListener('click', () => {
    panel.open = false
    closeBtn.blur()
    btn.focus()
  })
}

export function initSettingsPanel(
  onApplied?: () => void,
  onApplyCharacter?: () => void | Promise<void>,
): void {
  const selCharacter = el<HTMLSelectElement>('character-preset')
  const btnApplyCharacter = el<HTMLButtonElement>('btn-apply-character')

  for (const c of CHARACTER_PRESETS) {
    const o = document.createElement('option')
    o.value = c.id
    o.textContent = c.label
    selCharacter.appendChild(o)
  }

  const selChatPreset = el<HTMLSelectElement>('preset-chat')
  const inpChatBase = el<HTMLInputElement>('chat-base-url')
  const inpChatKey = el<HTMLInputElement>('chat-api-key')
  const selChatModel = el<HTMLSelectElement>('chat-model')
  const inpChatModelCustom = el<HTMLInputElement>('chat-model-custom')

  const selTtsPreset = el<HTMLSelectElement>('preset-tts')
  const inpTtsBase = el<HTMLInputElement>('tts-base-url')
  const inpTtsKey = el<HTMLInputElement>('tts-api-key')
  const selTtsModel = el<HTMLSelectElement>('tts-model')
  const inpTtsModelCustom = el<HTMLInputElement>('tts-model-custom')
  const selTtsVoice = el<HTMLSelectElement>('tts-voice')
  const selTtsChunkMode = el<HTMLSelectElement>('tts-chunk-mode')
  const inpTtsChunkMax = el<HTMLInputElement>('tts-chunk-max-chars')
  const inpTtsConcurrent = el<HTMLInputElement>('tts-concurrent-requests')
  const inpTtsFirstChunk = el<HTMLInputElement>('tts-first-chunk-max')
  const inpTtsSecondChunk = el<HTMLInputElement>('tts-second-chunk-max')
  const chkTtsFiller = el<HTMLInputElement>('tts-filler-enabled')
  const inpTtsMaxChunks = el<HTMLInputElement>('tts-max-chunks')
  const selSpeechLang = el<HTMLSelectElement>('speech-lang')
  const selSpeechMode = el<HTMLSelectElement>('speech-input-mode')
  const speechBrowserHint = el<HTMLParagraphElement>('speech-browser-hint')
  const dashFields = el<HTMLDivElement>('dashscope-speech-fields')
  const inpDashBase = el<HTMLInputElement>('dashscope-base-url')
  const inpDashKey = el<HTMLInputElement>('dashscope-api-key')
  const inpDashAudioModel = el<HTMLInputElement>('dashscope-audio-model')

  const btnSave = el<HTMLButtonElement>('btn-save-settings')

  for (const p of CHAT_PRESETS) {
    const o = document.createElement('option')
    o.value = p.id
    o.textContent = p.label
    selChatPreset.appendChild(o)
  }

  for (const p of TTS_PRESETS) {
    const o = document.createElement('option')
    o.value = p.id
    o.textContent = p.label
    selTtsPreset.appendChild(o)
  }

  for (const l of SPEECH_LANG_PRESETS) {
    const o = document.createElement('option')
    o.value = l.code
    o.textContent = `${l.label} (${l.code})`
    selSpeechLang.appendChild(o)
  }

  const openaiVoices = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']
  for (const v of openaiVoices) {
    const o = document.createElement('option')
    o.value = v
    o.textContent = v
    selTtsVoice.appendChild(o)
  }

  function fillChatModels(presetId: string) {
    selChatModel.innerHTML = ''
    const preset = CHAT_PRESETS.find((x) => x.id === presetId)
    if (!preset?.models.length) {
      const o = document.createElement('option')
      o.value = '__custom__'
      o.textContent = '自定义模型名'
      selChatModel.appendChild(o)
      return
    }
    for (const m of preset.models) {
      const o = document.createElement('option')
      o.value = m.id
      o.textContent = m.label
      selChatModel.appendChild(o)
    }
    const o = document.createElement('option')
    o.value = '__custom__'
    o.textContent = '其他…'
    selChatModel.appendChild(o)
  }

  function fillTtsModels(presetId: string) {
    selTtsModel.innerHTML = ''
    const preset = TTS_PRESETS.find((x) => x.id === presetId)
    const models = preset?.models ?? []
    if (!models.length) {
      const o = document.createElement('option')
      o.value = 'tts-1'
      o.textContent = 'tts-1'
      selTtsModel.appendChild(o)
      return
    }
    for (const m of models) {
      const o = document.createElement('option')
      o.value = m.id
      o.textContent = m.label
      selTtsModel.appendChild(o)
    }
    const o = document.createElement('option')
    o.value = '__custom__'
    o.textContent = '其他…'
    selTtsModel.appendChild(o)
  }

  function syncCustomModelVisibility() {
    inpChatModelCustom.hidden = selChatModel.value !== '__custom__'
    inpTtsModelCustom.hidden = selTtsModel.value !== '__custom__'
  }

  function syncSpeechModeUi() {
    const cloud = selSpeechMode.value === 'dashscope'
    dashFields.hidden = !cloud
    speechBrowserHint.hidden = cloud
    selSpeechLang.disabled = cloud
  }

  function loadFormFromRuntime() {
    const cfg = getRuntimeConfig()
    const f = runtimeConfigToForm(cfg)
    selChatPreset.value = f.chatPresetId
    inpChatBase.value = f.chatBaseUrl
    inpChatKey.value = f.chatApiKey
    fillChatModels(f.chatPresetId)
    const cm = f.chatModel
    if ([...selChatModel.options].some((o) => o.value === cm && o.value !== '__custom__')) {
      selChatModel.value = cm
      inpChatModelCustom.value = ''
    } else {
      selChatModel.value = '__custom__'
      inpChatModelCustom.value = cm
    }

    selTtsPreset.value = f.ttsPresetId
    inpTtsBase.value = f.ttsBaseUrl
    inpTtsKey.value = f.ttsApiKey
    fillTtsModels(f.ttsPresetId)
    const tm = f.ttsModel
    if ([...selTtsModel.options].some((o) => o.value === tm && o.value !== '__custom__')) {
      selTtsModel.value = tm
      inpTtsModelCustom.value = ''
    } else {
      selTtsModel.value = '__custom__'
      inpTtsModelCustom.value = tm
    }

    selTtsVoice.value = f.ttsVoice
    selTtsChunkMode.value = f.ttsChunkMode
    inpTtsChunkMax.value = String(f.ttsChunkMaxChars)
    inpTtsConcurrent.value = String(f.ttsConcurrentRequests)
    inpTtsFirstChunk.value = String(f.ttsFirstChunkMaxChars)
    inpTtsSecondChunk.value = String(f.ttsSecondChunkMaxChars)
    chkTtsFiller.checked = f.ttsFillerEnabled
    inpTtsMaxChunks.value = String(f.ttsMaxChunkCount)
    selSpeechLang.value = f.speechLang
    selSpeechMode.value = f.speechInputMode
    selCharacter.value = f.characterPresetId
    inpDashBase.value = f.dashscopeBaseUrl
    inpDashKey.value = f.dashscopeApiKey
    inpDashAudioModel.value = f.dashscopeAudioModel
    syncCustomModelVisibility()
    syncSpeechModeUi()
  }

  selChatPreset.addEventListener('change', () => {
    const id = selChatPreset.value
    if (id === 'custom') {
      fillChatModels(id)
      syncCustomModelVisibility()
      return
    }
    const applied = applyChatPreset(id)
    inpChatBase.value = applied.chatBase
    fillChatModels(id)
    if (applied.chatModel) {
      if ([...selChatModel.options].some((o) => o.value === applied.chatModel)) {
        selChatModel.value = applied.chatModel
      } else {
        selChatModel.value = '__custom__'
        inpChatModelCustom.value = applied.chatModel
      }
    }
    syncCustomModelVisibility()
  })

  selTtsPreset.addEventListener('change', () => {
    const id = selTtsPreset.value
    if (id === 'custom-tts') {
      fillTtsModels(id)
      syncCustomModelVisibility()
      return
    }
    const applied = applyTtsPreset(id)
    inpTtsBase.value = applied.ttsBase
    fillTtsModels(id)
    if (applied.ttsModel) {
      if ([...selTtsModel.options].some((o) => o.value === applied.ttsModel)) {
        selTtsModel.value = applied.ttsModel
      } else {
        selTtsModel.value = '__custom__'
        inpTtsModelCustom.value = applied.ttsModel
      }
    }
    selTtsVoice.value = applied.ttsVoice
    syncCustomModelVisibility()
  })

  selChatModel.addEventListener('change', syncCustomModelVisibility)
  selTtsModel.addEventListener('change', syncCustomModelVisibility)
  selSpeechMode.addEventListener('change', syncSpeechModeUi)

  btnApplyCharacter.addEventListener('click', () => {
    persistCharacterPresetId(selCharacter.value)
    void Promise.resolve(onApplyCharacter?.())
  })

  btnSave.addEventListener('click', () => {
    const chatModel =
      selChatModel.value === '__custom__'
        ? inpChatModelCustom.value.trim()
        : selChatModel.value
    const ttsModel =
      selTtsModel.value === '__custom__'
        ? inpTtsModelCustom.value.trim()
        : selTtsModel.value

    const speechMode = selSpeechMode.value as SpeechInputMode
    const chunkMax = parseInt(inpTtsChunkMax.value, 10)
    const concurrent = parseInt(inpTtsConcurrent.value, 10)
    const firstChunk = parseInt(inpTtsFirstChunk.value, 10)
    const secondChunk = parseInt(inpTtsSecondChunk.value, 10)
    const maxChunks = parseInt(inpTtsMaxChunks.value, 10)
    persistFormToStorage({
      chatPresetId: selChatPreset.value,
      chatBaseUrl: inpChatBase.value.trim(),
      chatApiKey: inpChatKey.value.trim(),
      chatModel,
      ttsPresetId: selTtsPreset.value,
      ttsBaseUrl: inpTtsBase.value.trim(),
      ttsApiKey: inpTtsKey.value.trim(),
      ttsModel,
      ttsVoice: selTtsVoice.value,
      ttsFormat: 'mp3',
      speechLang: selSpeechLang.value,
      speechInputMode: speechMode === 'dashscope' ? 'dashscope' : 'browser',
      dashscopeBaseUrl: inpDashBase.value.trim(),
      dashscopeApiKey: inpDashKey.value.trim(),
      dashscopeAudioModel: inpDashAudioModel.value.trim() || 'qwen2-audio-instruct',
      ttsChunkMode: normalizeTtsChunkMode(selTtsChunkMode.value),
      ttsChunkMaxChars: Number.isFinite(chunkMax) ? chunkMax : 96,
      ttsConcurrentRequests: Number.isFinite(concurrent) ? concurrent : 3,
      ttsFirstChunkMaxChars: Number.isFinite(firstChunk) ? firstChunk : 24,
      ttsSecondChunkMaxChars: Number.isFinite(secondChunk) ? secondChunk : 88,
      ttsFillerEnabled: chkTtsFiller.checked,
      ttsMaxChunkCount: Number.isFinite(maxChunks) ? maxChunks : 3,
    })
    onApplied?.()
    const hint = document.querySelector('#settings-hint')
    if (hint) {
      hint.textContent =
        '已保存到本机。若出现跨域，请将相同 Chat/TTS Base 写入 .env（VITE_CHAT_BASE_URL / VITE_TTS_BASE_URL）后执行 npm run dev 重启。'
    }
  })

  loadFormFromRuntime()
  initSettingsTabs()
}
