import { normalizeCharacterPresetId } from '../config/character-presets'
import { findChatPreset, findTtsPreset } from '../config/provider-presets'
import {
  normalizeTtsChunkMode,
  type TtsChunkMode,
} from './tts-chunks'

export const SETTINGS_STORAGE_KEY = 'bukechat-settings-v1'

const DEFAULT_DASHSCOPE_ORIGIN = 'https://dashscope.aliyuncs.com'

export type SpeechInputMode = 'browser' | 'dashscope'

function normalizeSpeechInputMode(
  raw: string | undefined,
): SpeechInputMode {
  return raw === 'dashscope' ? 'dashscope' : 'browser'
}

export type RuntimeConfig = {
  chatPresetId: string
  chatBase: string
  chatApiKey: string
  chatModel: string
  ttsPresetId: string
  ttsBase: string
  ttsApiKey: string
  ttsModel: string
  ttsVoice: string
  ttsFormat: string
  ttsMode: 'mimo-tts' | 'openai'
  speechLang: string
  speechInputMode: SpeechInputMode
  /** 多模态语音转写根地址，默认 https://dashscope.aliyuncs.com */
  dashscopeBase: string
  /** 百炼 Key；空则回退 chatApiKey */
  dashscopeApiKey: string
  /** 如 qwen2-audio-instruct、qwen-audio-turbo */
  dashscopeAudioModel: string
  /** Live2D 内置角色预设 id（见 character-presets） */
  characterPresetId: string
  /** TTS 分块：整段 / 按句 / 再按长度与逗号拆（更多请求、首段更快） */
  ttsChunkMode: TtsChunkMode
  /** aggressive 模式下子块最大字数（约 32–400） */
  ttsChunkMaxChars: number
  /**
   * 同时发起的 TTS 请求数（滑动窗口）：播当前段时后续多段已在下载，减少句间等待。
   * 整段模式固定为 1。上限 3 以控制费用峰值。
   */
  ttsConcurrentRequests: number
  /** 首段 TTS 最大字数（多段渐进），尽量短以最快首包 */
  ttsFirstChunkMaxChars: number
  /** 第二段最大字数（第三段为剩余，通常最长） */
  ttsSecondChunkMaxChars: number
  /** 正式 TTS 前先播随机垫语气音（本地文件），为并发合成争取时间 */
  ttsFillerEnabled: boolean
  /** 单次回复最多几段渐进 TTS，默认 3 */
  ttsMaxChunkCount: number
}

export type StoredSettingsV1 = {
  chatPresetId?: string
  chatBaseUrl?: string
  chatApiKey?: string
  chatModel?: string
  ttsPresetId?: string
  ttsBaseUrl?: string
  ttsApiKey?: string
  ttsModel?: string
  ttsVoice?: string
  ttsFormat?: string
  speechLang?: string
  speechInputMode?: SpeechInputMode
  dashscopeBaseUrl?: string
  dashscopeApiKey?: string
  dashscopeAudioModel?: string
  characterPresetId?: string
  ttsChunkMode?: string
  ttsChunkMaxChars?: number
  ttsConcurrentRequests?: number
  ttsFirstChunkMaxChars?: number
  ttsSecondChunkMaxChars?: number
  ttsFillerEnabled?: boolean
  ttsMaxChunkCount?: number
}

export type EnvDefaults = {
  chatBase: string
  chatApiKey: string
  chatModel: string
  ttsBase: string
  ttsApiKey: string
  ttsModel: string
  ttsVoice: string
  ttsFormat: string
  speechLang: string
  speechInputMode: SpeechInputMode
  dashscopeBase: string
  dashscopeApiKey: string
  dashscopeAudioModel: string
  defaultCharacterPresetId: string
  ttsChunkMode: TtsChunkMode
  ttsChunkMaxChars: number
  ttsConcurrentRequests: number
  ttsFirstChunkMaxChars: number
  ttsSecondChunkMaxChars: number
  ttsFillerEnabled: boolean
  ttsMaxChunkCount: number
}

export function deriveTtsMode(model: string): 'mimo-tts' | 'openai' {
  return model === 'mimo-v2-tts' ? 'mimo-tts' : 'openai'
}

function clampTtsChunkMaxChars(n: number): number {
  return Math.min(400, Math.max(32, Math.floor(n)))
}

function clampTtsConcurrentRequests(n: number): number {
  if (!Number.isFinite(n)) return 3
  return Math.min(3, Math.max(1, Math.floor(n)))
}

function clampTtsFirstChunkMaxChars(n: number): number {
  if (!Number.isFinite(n)) return 24
  return Math.min(48, Math.max(12, Math.floor(n)))
}

function clampTtsSecondChunkMaxChars(n: number, firstCap: number): number {
  if (!Number.isFinite(n)) return Math.min(200, Math.max(firstCap + 16, 80))
  return Math.min(280, Math.max(firstCap + 8, Math.floor(n)))
}

function clampTtsMaxChunkCount(n: number): number {
  if (!Number.isFinite(n)) return 3
  return Math.min(3, Math.max(1, Math.floor(n)))
}

function mergeStoredFillerEnabled(
  raw: unknown,
  env: boolean,
): boolean {
  if (raw === false || raw === 'false') return false
  if (raw === true || raw === 'true') return true
  if (typeof raw === 'boolean') return raw
  return env
}

function loadStoredRaw(): StoredSettingsV1 | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as StoredSettingsV1
  } catch {
    return null
  }
}

export function saveStoredSettings(s: StoredSettingsV1): void {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(s))
}

export function clearStoredSettings(): void {
  localStorage.removeItem(SETTINGS_STORAGE_KEY)
}

/** 由 import.meta.env 构造（在 main 入口调用一次传入） */
export function buildEnvDefaults(e: Record<string, string | undefined>): EnvDefaults {
  const chatBase = (
    e.VITE_CHAT_BASE_URL ??
    e.VITE_OPENAI_BASE_URL ??
    ''
  ).replace(/\/$/, '')
  const ttsBase = (
    e.VITE_TTS_BASE_URL ??
    e.VITE_OPENAI_BASE_URL ??
    chatBase
  ).replace(/\/$/, '')
  const ttsFirstChunkMaxChars = clampTtsFirstChunkMaxChars(
    parseInt(String(e.VITE_TTS_FIRST_CHUNK_MAX_CHARS ?? '24'), 10) || 24,
  )
  return {
    chatBase,
    chatApiKey: e.VITE_CHAT_API_KEY ?? e.VITE_OPENAI_API_KEY ?? '',
    chatModel:
      e.VITE_CHAT_MODEL ?? e.VITE_OPENAI_MODEL ?? 'ark-code-latest',
    ttsBase,
    ttsApiKey: e.VITE_TTS_API_KEY ?? e.VITE_OPENAI_API_KEY ?? '',
    ttsModel: e.VITE_TTS_MODEL ?? 'mimo-v2-tts',
    ttsVoice: e.VITE_TTS_VOICE ?? 'alloy',
    ttsFormat: e.VITE_TTS_FORMAT ?? 'mp3',
    speechLang: e.VITE_SPEECH_LANG ?? 'zh-CN',
    speechInputMode: normalizeSpeechInputMode(e.VITE_SPEECH_INPUT_MODE),
    dashscopeBase: (e.VITE_DASHSCOPE_BASE_URL ?? '').replace(/\/$/, ''),
    dashscopeApiKey: e.VITE_DASHSCOPE_API_KEY ?? '',
    dashscopeAudioModel:
      e.VITE_DASHSCOPE_AUDIO_MODEL ?? 'qwen2-audio-instruct',
    defaultCharacterPresetId: normalizeCharacterPresetId(
      e.VITE_CHARACTER_PRESET,
    ),
    ttsChunkMode: normalizeTtsChunkMode(
      (e.VITE_TTS_CHUNK_MODE ?? '').trim() || 'sentence',
    ),
    ttsChunkMaxChars: clampTtsChunkMaxChars(
      parseInt(String(e.VITE_TTS_CHUNK_MAX_CHARS ?? '96'), 10) || 96,
    ),
    ttsConcurrentRequests: clampTtsConcurrentRequests(
      parseInt(String(e.VITE_TTS_CONCURRENT_REQUESTS ?? '3'), 10) || 3,
    ),
    ttsFirstChunkMaxChars,
    ttsSecondChunkMaxChars: clampTtsSecondChunkMaxChars(
      parseInt(String(e.VITE_TTS_SECOND_CHUNK_MAX_CHARS ?? '88'), 10) || 88,
      ttsFirstChunkMaxChars,
    ),
    ttsFillerEnabled:
      String(e.VITE_TTS_FILLER ?? 'true').trim().toLowerCase() !== 'false',
    ttsMaxChunkCount: clampTtsMaxChunkCount(
      parseInt(String(e.VITE_TTS_MAX_CHUNKS ?? '3'), 10) || 3,
    ),
  }
}

export function mergeToRuntimeConfig(
  env: EnvDefaults,
  stored: StoredSettingsV1 | null,
): RuntimeConfig {
  const s = stored ?? {}
  const chatBase = (s.chatBaseUrl ?? env.chatBase).replace(/\/$/, '')
  const chatModel = s.chatModel ?? env.chatModel
  const ttsBase = (s.ttsBaseUrl ?? env.ttsBase).replace(/\/$/, '')
  const ttsModel = s.ttsModel ?? env.ttsModel
  const dashFromStore = s.dashscopeBaseUrl?.trim()
  const dashscopeBase = (
    dashFromStore ||
    env.dashscopeBase ||
    DEFAULT_DASHSCOPE_ORIGIN
  ).replace(/\/$/, '')
  const ttsFirstChunkMaxChars = clampTtsFirstChunkMaxChars(
    s.ttsFirstChunkMaxChars !== undefined &&
      Number.isFinite(Number(s.ttsFirstChunkMaxChars))
      ? Number(s.ttsFirstChunkMaxChars)
      : env.ttsFirstChunkMaxChars,
  )
  return {
    chatPresetId: s.chatPresetId ?? 'custom',
    chatBase,
    chatApiKey: s.chatApiKey ?? env.chatApiKey,
    chatModel,
    ttsPresetId: s.ttsPresetId ?? 'custom-tts',
    ttsBase,
    ttsApiKey: s.ttsApiKey ?? env.ttsApiKey,
    ttsModel,
    ttsVoice: s.ttsVoice ?? env.ttsVoice,
    ttsFormat: s.ttsFormat ?? env.ttsFormat,
    ttsMode: deriveTtsMode(ttsModel),
    speechLang: s.speechLang ?? env.speechLang,
    speechInputMode: s.speechInputMode ?? env.speechInputMode,
    dashscopeBase,
    dashscopeApiKey: s.dashscopeApiKey ?? env.dashscopeApiKey,
    dashscopeAudioModel:
      s.dashscopeAudioModel ?? env.dashscopeAudioModel,
    characterPresetId: normalizeCharacterPresetId(
      s.characterPresetId ?? env.defaultCharacterPresetId,
    ),
    ttsChunkMode:
      s.ttsChunkMode !== undefined && String(s.ttsChunkMode).trim() !== ''
        ? normalizeTtsChunkMode(String(s.ttsChunkMode))
        : env.ttsChunkMode,
    ttsChunkMaxChars: clampTtsChunkMaxChars(
      s.ttsChunkMaxChars !== undefined &&
      Number.isFinite(Number(s.ttsChunkMaxChars))
        ? Number(s.ttsChunkMaxChars)
        : env.ttsChunkMaxChars,
    ),
    ttsConcurrentRequests: clampTtsConcurrentRequests(
      s.ttsConcurrentRequests !== undefined &&
      Number.isFinite(Number(s.ttsConcurrentRequests))
        ? Number(s.ttsConcurrentRequests)
        : env.ttsConcurrentRequests,
    ),
    ttsFirstChunkMaxChars,
    ttsSecondChunkMaxChars: clampTtsSecondChunkMaxChars(
      s.ttsSecondChunkMaxChars !== undefined &&
      Number.isFinite(Number(s.ttsSecondChunkMaxChars))
        ? Number(s.ttsSecondChunkMaxChars)
        : env.ttsSecondChunkMaxChars,
      ttsFirstChunkMaxChars,
    ),
    ttsFillerEnabled: mergeStoredFillerEnabled(
      s.ttsFillerEnabled,
      env.ttsFillerEnabled,
    ),
    ttsMaxChunkCount: clampTtsMaxChunkCount(
      s.ttsMaxChunkCount !== undefined &&
      Number.isFinite(Number(s.ttsMaxChunkCount))
        ? Number(s.ttsMaxChunkCount)
        : env.ttsMaxChunkCount,
    ),
  }
}

let envDefaultsCache: EnvDefaults | null = null
let runtimeCache: RuntimeConfig | null = null

export function initRuntimeConfigFromEnv(
  env: Record<string, string | undefined>,
): void {
  envDefaultsCache = buildEnvDefaults(env)
  runtimeCache = mergeToRuntimeConfig(envDefaultsCache, loadStoredRaw())
}

export function getRuntimeConfig(): RuntimeConfig {
  if (!runtimeCache) {
    throw new Error('initRuntimeConfigFromEnv must be called first')
  }
  return runtimeCache
}

export function refreshRuntimeConfigFromStorage(): void {
  if (!envDefaultsCache) return
  runtimeCache = mergeToRuntimeConfig(envDefaultsCache, loadStoredRaw())
}

export function persistFormToStorage(form: {
  chatPresetId: string
  chatBaseUrl: string
  chatApiKey: string
  chatModel: string
  ttsPresetId: string
  ttsBaseUrl: string
  ttsApiKey: string
  ttsModel: string
  ttsVoice: string
  ttsFormat: string
  speechLang: string
  speechInputMode: SpeechInputMode
  dashscopeBaseUrl: string
  dashscopeApiKey: string
  dashscopeAudioModel: string
  ttsChunkMode: TtsChunkMode
  ttsChunkMaxChars: number
  ttsConcurrentRequests: number
  ttsFirstChunkMaxChars: number
  ttsSecondChunkMaxChars: number
  ttsFillerEnabled: boolean
  ttsMaxChunkCount: number
}): void {
  const cur = loadStoredRaw() ?? {}
  saveStoredSettings({
    ...cur,
    chatPresetId: form.chatPresetId,
    chatBaseUrl: form.chatBaseUrl,
    chatApiKey: form.chatApiKey,
    chatModel: form.chatModel,
    ttsPresetId: form.ttsPresetId,
    ttsBaseUrl: form.ttsBaseUrl,
    ttsApiKey: form.ttsApiKey,
    ttsModel: form.ttsModel,
    ttsVoice: form.ttsVoice,
    ttsFormat: form.ttsFormat,
    speechLang: form.speechLang,
    speechInputMode: form.speechInputMode,
    dashscopeBaseUrl: form.dashscopeBaseUrl,
    dashscopeApiKey: form.dashscopeApiKey,
    dashscopeAudioModel: form.dashscopeAudioModel,
    ttsChunkMode: form.ttsChunkMode,
    ttsChunkMaxChars: clampTtsChunkMaxChars(form.ttsChunkMaxChars),
    ttsConcurrentRequests: clampTtsConcurrentRequests(
      form.ttsConcurrentRequests,
    ),
    ttsFirstChunkMaxChars: clampTtsFirstChunkMaxChars(
      form.ttsFirstChunkMaxChars,
    ),
    ttsSecondChunkMaxChars: clampTtsSecondChunkMaxChars(
      form.ttsSecondChunkMaxChars,
      clampTtsFirstChunkMaxChars(form.ttsFirstChunkMaxChars),
    ),
    ttsFillerEnabled: form.ttsFillerEnabled,
    ttsMaxChunkCount: clampTtsMaxChunkCount(form.ttsMaxChunkCount),
  })
  refreshRuntimeConfigFromStorage()
}

export function persistCharacterPresetId(presetId: string): void {
  const cur = loadStoredRaw() ?? {}
  saveStoredSettings({
    ...cur,
    characterPresetId: normalizeCharacterPresetId(presetId),
  })
  refreshRuntimeConfigFromStorage()
}

export function applyChatPreset(
  presetId: string,
): Pick<RuntimeConfig, 'chatBase' | 'chatModel'> & { presetId: string } {
  const p = findChatPreset(presetId)
  if (!p || p.id === 'custom') {
    return {
      presetId: 'custom',
      chatBase: '',
      chatModel: '',
    }
  }
  const model = p.models[0]?.id ?? ''
  return { presetId: p.id, chatBase: p.defaultBase.replace(/\/$/, ''), chatModel: model }
}

export function applyTtsPreset(
  presetId: string,
): Pick<RuntimeConfig, 'ttsBase' | 'ttsModel' | 'ttsVoice' | 'ttsMode'> & {
  presetId: string
} {
  const p = findTtsPreset(presetId)
  if (!p || p.id === 'custom-tts') {
    return {
      presetId: 'custom-tts',
      ttsBase: '',
      ttsModel: 'tts-1',
      ttsVoice: 'alloy',
      ttsMode: 'openai',
    }
  }
  return {
    presetId: p.id,
    ttsBase: p.defaultBase.replace(/\/$/, ''),
    ttsModel: p.defaultModel,
    ttsVoice: p.defaultVoice ?? 'alloy',
    ttsMode: p.mode,
  }
}

export function runtimeConfigToForm(cfg: RuntimeConfig): {
  chatPresetId: string
  chatBaseUrl: string
  chatApiKey: string
  chatModel: string
  ttsPresetId: string
  ttsBaseUrl: string
  ttsApiKey: string
  ttsModel: string
  ttsVoice: string
  ttsFormat: string
  speechLang: string
  speechInputMode: SpeechInputMode
  dashscopeBaseUrl: string
  dashscopeApiKey: string
  dashscopeAudioModel: string
  characterPresetId: string
  ttsChunkMode: TtsChunkMode
  ttsChunkMaxChars: number
  ttsConcurrentRequests: number
  ttsFirstChunkMaxChars: number
  ttsSecondChunkMaxChars: number
  ttsFillerEnabled: boolean
  ttsMaxChunkCount: number
} {
  return {
    chatPresetId: cfg.chatPresetId,
    chatBaseUrl: cfg.chatBase,
    chatApiKey: cfg.chatApiKey,
    chatModel: cfg.chatModel,
    ttsPresetId: cfg.ttsPresetId,
    ttsBaseUrl: cfg.ttsBase,
    ttsApiKey: cfg.ttsApiKey,
    ttsModel: cfg.ttsModel,
    ttsVoice: cfg.ttsVoice,
    ttsFormat: cfg.ttsFormat,
    speechLang: cfg.speechLang,
    speechInputMode: cfg.speechInputMode,
    dashscopeBaseUrl: cfg.dashscopeBase,
    dashscopeApiKey: cfg.dashscopeApiKey,
    dashscopeAudioModel: cfg.dashscopeAudioModel,
    characterPresetId: cfg.characterPresetId,
    ttsChunkMode: cfg.ttsChunkMode,
    ttsChunkMaxChars: cfg.ttsChunkMaxChars,
    ttsConcurrentRequests: cfg.ttsConcurrentRequests,
    ttsFirstChunkMaxChars: cfg.ttsFirstChunkMaxChars,
    ttsSecondChunkMaxChars: cfg.ttsSecondChunkMaxChars,
    ttsFillerEnabled: cfg.ttsFillerEnabled,
    ttsMaxChunkCount: cfg.ttsMaxChunkCount,
  }
}
