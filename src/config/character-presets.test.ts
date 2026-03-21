import { describe, expect, it } from 'vitest'
import { resolveCharacterAssetUrls } from './character-presets'

describe('resolveCharacterAssetUrls', () => {
  it('内置 kei-vowels-pro', () => {
    const u = resolveCharacterAssetUrls({
      presetId: 'kei-vowels-pro',
      envModelUrl: undefined,
      envMotionsyncUrl: undefined,
    })
    expect(u.modelUrl).toContain('kei_vowels_pro.model3.json')
    expect(u.motionsyncUrl).toContain('motionsync3.json')
  })

  it('内置 kei-basic', () => {
    const u = resolveCharacterAssetUrls({
      presetId: 'kei-basic',
      envModelUrl: undefined,
      envMotionsyncUrl: undefined,
    })
    expect(u.modelUrl).toContain('Kei_basic.model3.json')
  })

  it('custom-env 使用 .env 路径', () => {
    const u = resolveCharacterAssetUrls({
      presetId: 'custom-env',
      envModelUrl: '/m/x.model3.json',
      envMotionsyncUrl: '/m/x.motionsync3.json',
    })
    expect(u.modelUrl).toBe('/m/x.model3.json')
    expect(u.motionsyncUrl).toBe('/m/x.motionsync3.json')
  })

  it('custom-env 缺 env 时回退第一套内置', () => {
    const u = resolveCharacterAssetUrls({
      presetId: 'custom-env',
      envModelUrl: '',
      envMotionsyncUrl: undefined,
    })
    expect(u.modelUrl).toContain('kei_vowels_pro')
  })
})
