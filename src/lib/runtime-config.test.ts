import { describe, expect, it } from 'vitest'
import {
  buildEnvDefaults,
  deriveTtsMode,
  mergeToRuntimeConfig,
  type EnvDefaults,
} from './runtime-config'

const sampleEnv: EnvDefaults = {
  chatBase: 'https://ark.cn-beijing.volces.com/api/coding/v3',
  chatApiKey: 'ck',
  chatModel: 'ark-code-latest',
  ttsBase: 'https://api.xiaomimimo.com/v1',
  ttsApiKey: 'tk',
  ttsModel: 'mimo-v2-tts',
  ttsVoice: 'alloy',
  ttsFormat: 'mp3',
  speechLang: 'zh-CN',
  speechInputMode: 'browser',
  dashscopeBase: '',
  dashscopeApiKey: '',
  dashscopeAudioModel: 'qwen2-audio-instruct',
  defaultCharacterPresetId: 'kei-vowels-pro',
  ttsChunkMode: 'sentence',
  ttsChunkMaxChars: 96,
  ttsConcurrentRequests: 3,
  ttsFirstChunkMaxChars: 24,
  ttsSecondChunkMaxChars: 88,
  ttsFillerEnabled: true,
  ttsMaxChunkCount: 3,
}

describe('deriveTtsMode', () => {
  it('mimo-v2-tts 使用 mimo-tts', () => {
    expect(deriveTtsMode('mimo-v2-tts')).toBe('mimo-tts')
  })
  it('其他模型走 openai 式 speech', () => {
    expect(deriveTtsMode('tts-1')).toBe('openai')
  })
})

describe('mergeToRuntimeConfig', () => {
  it('无 localStorage 时使用 env 默认', () => {
    const c = mergeToRuntimeConfig(sampleEnv, null)
    expect(c.chatBase).toContain('volces.com')
    expect(c.chatModel).toBe('ark-code-latest')
    expect(c.ttsMode).toBe('mimo-tts')
    expect(c.chatPresetId).toBe('custom')
    expect(c.characterPresetId).toBe('kei-vowels-pro')
    expect(c.ttsChunkMode).toBe('sentence')
    expect(c.ttsConcurrentRequests).toBe(3)
    expect(c.ttsFirstChunkMaxChars).toBe(24)
    expect(c.ttsSecondChunkMaxChars).toBe(88)
    expect(c.ttsFillerEnabled).toBe(true)
    expect(c.ttsMaxChunkCount).toBe(3)
  })

  it('localStorage 覆盖 base 与模型', () => {
    const c = mergeToRuntimeConfig(sampleEnv, {
      chatBaseUrl: 'http://127.0.0.1:11434/v1',
      chatModel: 'llama3.2',
      ttsModel: 'tts-1',
      characterPresetId: 'kei-basic',
    })
    expect(c.chatBase).toBe('http://127.0.0.1:11434/v1')
    expect(c.chatModel).toBe('llama3.2')
    expect(c.ttsMode).toBe('openai')
    expect(c.characterPresetId).toBe('kei-basic')
  })

  it('localStorage 覆盖 TTS 分块', () => {
    const c = mergeToRuntimeConfig(sampleEnv, {
      ttsChunkMode: 'sentence',
      ttsChunkMaxChars: 120,
    })
    expect(c.ttsChunkMode).toBe('sentence')
    expect(c.ttsChunkMaxChars).toBe(120)
  })
})

describe('buildEnvDefaults', () => {
  it('从 Vite 风格 env 对象读取', () => {
    const e = buildEnvDefaults({
      VITE_CHAT_BASE_URL: 'https://a.com/v1',
      VITE_CHAT_API_KEY: 'k',
      VITE_CHAT_MODEL: 'm',
      VITE_TTS_BASE_URL: 'https://b.com/v1',
      VITE_TTS_API_KEY: 't',
      VITE_TTS_MODEL: 'mimo-v2-tts',
    })
    expect(e.chatBase).toBe('https://a.com/v1')
    expect(e.ttsBase).toBe('https://b.com/v1')
    expect(e.defaultCharacterPresetId).toBe('kei-vowels-pro')
    expect(e.ttsChunkMode).toBe('sentence')
  })
  it('VITE_CHARACTER_PRESET 影响默认角色', () => {
    const e = buildEnvDefaults({
      VITE_CHARACTER_PRESET: 'kei-basic',
    })
    expect(e.defaultCharacterPresetId).toBe('kei-basic')
  })
  it('TTS 分块 env', () => {
    const e = buildEnvDefaults({
      VITE_TTS_CHUNK_MODE: 'aggressive',
      VITE_TTS_CHUNK_MAX_CHARS: '64',
    })
    expect(e.ttsChunkMode).toBe('aggressive')
    expect(e.ttsChunkMaxChars).toBe(64)
  })
  it('首段字数与垫音 env', () => {
    expect(buildEnvDefaults({}).ttsFirstChunkMaxChars).toBe(24)
    expect(buildEnvDefaults({}).ttsSecondChunkMaxChars).toBeGreaterThanOrEqual(
      80,
    )
    expect(buildEnvDefaults({}).ttsFillerEnabled).toBe(true)
    expect(
      buildEnvDefaults({ VITE_TTS_FIRST_CHUNK_MAX_CHARS: '20' })
        .ttsFirstChunkMaxChars,
    ).toBe(20)
    expect(buildEnvDefaults({ VITE_TTS_FILLER: 'false' }).ttsFillerEnabled).toBe(
      false,
    )
  })

  it('VITE_TTS_CHUNK_MODE=whole 为整段', () => {
    const e = buildEnvDefaults({ VITE_TTS_CHUNK_MODE: 'whole' })
    expect(e.ttsChunkMode).toBe('whole')
  })
  it('未配置 VITE_TTS_CHUNK_MODE 时默认 sentence', () => {
    expect(buildEnvDefaults({}).ttsChunkMode).toBe('sentence')
  })
  it('并行 TTS 路数 env（上限 3）', () => {
    expect(buildEnvDefaults({}).ttsConcurrentRequests).toBe(3)
    expect(
      buildEnvDefaults({ VITE_TTS_CONCURRENT_REQUESTS: '2' })
        .ttsConcurrentRequests,
    ).toBe(2)
    expect(
      buildEnvDefaults({ VITE_TTS_CONCURRENT_REQUESTS: '8' })
        .ttsConcurrentRequests,
    ).toBe(3)
  })
})
