import { describe, expect, it } from 'vitest'
import { extractMultimodalAssistantText } from './dashscope-multimodal'

describe('extractMultimodalAssistantText', () => {
  it('解析 array content', () => {
    const text = extractMultimodalAssistantText({
      output: {
        choices: [
          {
            message: {
              content: [{ text: '你好' }, { text: '世界' }],
            },
          },
        ],
      },
    })
    expect(text).toBe('你好世界')
  })

  it('解析 string content', () => {
    expect(
      extractMultimodalAssistantText({
        output: { choices: [{ message: { content: '  纯文本  ' } }] },
      }),
    ).toBe('纯文本')
  })

  it('缺字段返回空', () => {
    expect(extractMultimodalAssistantText({})).toBe('')
  })
})
