import { describe, expect, it } from 'vitest'
import { hintForBrowserSpeechError } from './speech-recognition-errors'

describe('hintForBrowserSpeechError', () => {
  it('aborted 不提示', () => {
    expect(hintForBrowserSpeechError('aborted')).toBe('ignore')
  })

  it('network 给出可操作的说明（含百炼备选）', () => {
    const h = hintForBrowserSpeechError('network')
    expect(h).not.toBe('ignore')
    expect(h).toContain('网络')
    expect(h).toContain('百炼')
  })

  it('常见错误码有固定中文提示', () => {
    expect(hintForBrowserSpeechError('not-allowed')).toContain('权限')
    expect(hintForBrowserSpeechError('no-speech')).toContain('没听清')
    expect(hintForBrowserSpeechError('audio-capture')).toContain('麦克风')
  })

  it('未知码回退为带 code 的提示', () => {
    expect(hintForBrowserSpeechError('weird-code')).toBe('语音识别：weird-code')
  })

  it('空字符串当作 unknown', () => {
    expect(hintForBrowserSpeechError('')).toBe('语音识别：unknown')
  })
})
