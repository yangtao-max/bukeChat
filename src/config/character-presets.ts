/** 内置 Live2D 角色（Cubism 4 + MotionSync3），资源在 public/models/ */

export type CharacterPreset = {
  id: string
  label: string
  modelUrl: string
  motionsyncUrl: string
}

export const DEFAULT_CHARACTER_PRESET_ID = 'kei-vowels-pro'

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'kei-vowels-pro',
    label: 'Kei Vowels Pro（Q 版）',
    modelUrl: '/models/kei_vowels_pro/kei_vowels_pro.model3.json',
    motionsyncUrl: '/models/kei_vowels_pro/kei_vowels_pro.motionsync3.json',
  },
  {
    id: 'kei-basic',
    label: 'Kei Basic（官方 MotionSync 示例）',
    modelUrl: '/models/kei_basic/Kei_basic.model3.json',
    motionsyncUrl: '/models/kei_basic/Kei_basic.motionsync3.json',
  },
  {
    id: 'custom-env',
    label: '自定义（.env 的 VITE_MODEL_URL / VITE_MOTIONSYNC_URL）',
    modelUrl: '',
    motionsyncUrl: '',
  },
]

export function findCharacterPreset(id: string): CharacterPreset | undefined {
  return CHARACTER_PRESETS.find((c) => c.id === id)
}

const KNOWN_IDS = new Set(CHARACTER_PRESETS.map((c) => c.id))

export function normalizeCharacterPresetId(raw: string | undefined): string {
  if (raw && KNOWN_IDS.has(raw)) return raw
  return DEFAULT_CHARACTER_PRESET_ID
}

/** 解析当前应加载的 model3 / motionsync3 路径（支持 .env 完全自定义） */
export function resolveCharacterAssetUrls(options: {
  presetId: string
  envModelUrl: string | undefined
  envMotionsyncUrl: string | undefined
}): { modelUrl: string; motionsyncUrl: string } {
  const { presetId, envModelUrl, envMotionsyncUrl } = options
  if (presetId === 'custom-env') {
    const m = envModelUrl?.trim()
    const s = envMotionsyncUrl?.trim()
    if (m && s) return { modelUrl: m, motionsyncUrl: s }
    return {
      modelUrl: CHARACTER_PRESETS[0].modelUrl,
      motionsyncUrl: CHARACTER_PRESETS[0].motionsyncUrl,
    }
  }
  const p = findCharacterPreset(presetId)
  if (p && p.modelUrl && p.motionsyncUrl) {
    return { modelUrl: p.modelUrl, motionsyncUrl: p.motionsyncUrl }
  }
  return {
    modelUrl: CHARACTER_PRESETS[0].modelUrl,
    motionsyncUrl: CHARACTER_PRESETS[0].motionsyncUrl,
  }
}
