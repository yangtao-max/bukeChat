import { describe, expect, it } from 'vitest'
import {
  capTtsChunkCount,
  splitTextForTts,
  splitTextProgressive,
} from './tts-chunks'

describe('splitTextForTts', () => {
  it('whole 不拆', () => {
    expect(splitTextForTts('你好。世界！', 'whole', 96)).toEqual(['你好。世界！'])
  })

  it('sentence 按句号拆', () => {
    const p = splitTextForTts('第一句。第二句！第三', 'sentence', 96)
    expect(p.length).toBeGreaterThanOrEqual(2)
    expect(p.join('')).toContain('第一句')
  })

  it('sentence 按换行与分号拆', () => {
    expect(splitTextForTts('A\nB', 'sentence', 96)).toEqual(['A', 'B'])
    expect(splitTextForTts('前；后', 'sentence', 96)).toEqual(['前', '后'])
  })

  it('sentence 超长无句号单句再按长度拆', () => {
    const long = '哈'.repeat(120)
    const p = splitTextForTts(long, 'sentence', 40)
    expect(p.length).toBeGreaterThan(1)
  })

  it('首段最大字数再拆第一句', () => {
    const one = '这是很长的一句没有任何标点但希望首包短一点的内容'
    const p = splitTextForTts(one, 'sentence', 96, 18)
    expect(p.length).toBeGreaterThan(1)
    expect(p[0]!.length).toBeLessThanOrEqual(18)
  })

  it('aggressive 对超长句再拆', () => {
    const long = '甲，'.repeat(40) + '。'
    const p = splitTextForTts(long, 'aggressive', 40)
    expect(p.length).toBeGreaterThan(1)
    p.forEach((x) => expect(x.length).toBeLessThanOrEqual(45))
  })

  it('capTtsChunkCount 合并到至多 3 段', () => {
    const nine = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
    expect(capTtsChunkCount(nine, 3)).toEqual(['123', '456', '789'])
    expect(capTtsChunkCount(['a', 'b'], 3)).toEqual(['a', 'b'])
  })
})

describe('splitTextProgressive', () => {
  const long =
    '这是第一段要短一点的内容，' +
    '中间第二段可以稍微长一些用来测试渐进分段逻辑是否按标点优先，' +
    '最后第三段吃掉所有剩余文字并且应该比前两段都更长才对得上产品预期。'

  it('三段时第 1 段不长于 firstMax，第 3 段非空', () => {
    const p = splitTextProgressive(long, 3, 24, 88)
    expect(p.length).toBeGreaterThanOrEqual(2)
    expect(p.length).toBeLessThanOrEqual(3)
    expect(p[0]!.length).toBeLessThanOrEqual(24)
    if (p.length === 3) {
      expect(p[1]!.length).toBeLessThanOrEqual(88)
      expect(p[2]!.length).toBeGreaterThan(0)
      expect(p[0]!.length + p[1]!.length).toBeLessThan(long.length)
      // 第二段明显短于第三段，优先让第二段 TTS 先完成
      expect(p[2]!.length).toBeGreaterThan(p[1]!.length + 8)
    }
  })

  it('两段模式只有首尾', () => {
    const p = splitTextProgressive(long, 2, 20, 80)
    expect(p).toHaveLength(2)
    expect(p[0]!.length).toBeLessThanOrEqual(20)
    expect(p[1]!.length).toBeGreaterThan(0)
  })
})
