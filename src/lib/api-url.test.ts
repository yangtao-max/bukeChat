import { describe, expect, it } from 'vitest'
import {
  buildViteProxyFromEnv,
  DASHSCOPE_MULTIMODAL_API_PATH,
  joinApi,
  parseApiBase,
  resolveChatFetchUrl,
  resolveDashscopeFetchUrl,
  resolveTtsFetchUrl,
  rewriteProxyPath,
  sameChatTtsBase,
} from './api-url'

describe('joinApi', () => {
  it('拼接 base 与 path', () => {
    expect(joinApi('https://a.com/v1', '/chat/completions')).toBe(
      'https://a.com/v1/chat/completions',
    )
    expect(joinApi('https://a.com/v1/', 'chat/completions')).toBe(
      'https://a.com/v1/chat/completions',
    )
  })
})

describe('parseApiBase', () => {
  it('解析火山 Coding 根地址', () => {
    const p = parseApiBase(
      'https://ark.cn-beijing.volces.com/api/coding/v3',
    )!
    expect(p.target).toBe('https://ark.cn-beijing.volces.com')
    expect(p.pathPrefix).toBe('/api/coding/v3')
  })

  it('解析小米 MiMo v1', () => {
    const p = parseApiBase('https://api.xiaomimimo.com/v1')!
    expect(p.target).toBe('https://api.xiaomimimo.com')
    expect(p.pathPrefix).toBe('/v1')
  })

  it('仅域名时 pathPrefix 为空', () => {
    const p = parseApiBase('https://api.openai.com')!
    expect(p.pathPrefix).toBe('')
  })

  it('空串返回 null', () => {
    expect(parseApiBase('')).toBeNull()
    expect(parseApiBase('   ')).toBeNull()
  })
})

describe('rewriteProxyPath', () => {
  const ark = parseApiBase(
    'https://ark.cn-beijing.volces.com/api/coding/v3',
  )!

  it('将 /__proxy/chat/chat/completions 改写为上游路径', () => {
    expect(rewriteProxyPath('/__proxy/chat', ark, '/__proxy/chat/chat/completions')).toBe(
      '/api/coding/v3/chat/completions',
    )
  })

  it('保留 query', () => {
    expect(
      rewriteProxyPath(
        '/__proxy/chat',
        ark,
        '/__proxy/chat/chat/completions?stream=1',
      ),
    ).toBe('/api/coding/v3/chat/completions?stream=1')
  })

  it('无 pathPrefix 时仅去掉代理前缀', () => {
    const root = parseApiBase('https://api.openai.com')!
    expect(
      rewriteProxyPath('/__proxy/chat', root, '/__proxy/chat/v1/models'),
    ).toBe('/v1/models')
  })
})

describe('resolveChatFetchUrl / resolveTtsFetchUrl', () => {
  it('生产环境直连完整 Base', () => {
    expect(
      resolveChatFetchUrl({
        apiPath: '/chat/completions',
        chatBase: 'https://ark.cn-beijing.volces.com/api/coding/v3',
        dev: false,
        devProxy: false,
      }),
    ).toBe('https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions')
  })

  it('开发 + 代理 走同源前缀', () => {
    expect(
      resolveChatFetchUrl({
        apiPath: '/chat/completions',
        chatBase: 'https://ark.cn-beijing.volces.com/api/coding/v3',
        dev: true,
        devProxy: true,
      }),
    ).toBe('/__proxy/chat/chat/completions')
  })

  it('开发 + 代理但 chatBase 为空则回退直连（避免 /__proxy 404）', () => {
    expect(
      resolveChatFetchUrl({
        apiPath: '/chat/completions',
        chatBase: '',
        dev: true,
        devProxy: true,
      }),
    ).toBe('/chat/completions')
  })

  it('TTS 与 Chat 同 Base 时共用 /__proxy/chat', () => {
    const base = 'https://api.xiaomimimo.com/v1'
    expect(
      resolveTtsFetchUrl({
        apiPath: '/chat/completions',
        chatBase: base,
        ttsBase: base,
        dev: true,
        devProxy: true,
      }),
    ).toBe('/__proxy/chat/chat/completions')
  })

  it('TTS 不同 Base 走 /__proxy/tts', () => {
    expect(
      resolveTtsFetchUrl({
        apiPath: '/chat/completions',
        chatBase: 'https://ark.cn-beijing.volces.com/api/coding/v3',
        ttsBase: 'https://api.xiaomimimo.com/v1',
        dev: true,
        devProxy: true,
      }),
    ).toBe('/__proxy/tts/chat/completions')
  })

  it('DashScope 多模态 开发代理走 /__proxy/dashscope', () => {
    expect(
      resolveDashscopeFetchUrl({
        dashscopeBase: 'https://dashscope.aliyuncs.com',
        dev: true,
        devProxy: true,
      }),
    ).toBe(joinApi('/__proxy/dashscope', DASHSCOPE_MULTIMODAL_API_PATH))
  })
})

describe('sameChatTtsBase', () => {
  it('忽略末尾斜杠', () => {
    expect(sameChatTtsBase('https://x/v1', 'https://x/v1/')).toBe(true)
    expect(sameChatTtsBase('https://x/v1', 'https://y/v1')).toBe(false)
  })
})

describe('buildViteProxyFromEnv', () => {
  it('火山 + 小米 生成两个代理', () => {
    const p = buildViteProxyFromEnv({
      VITE_CHAT_BASE_URL: 'https://ark.cn-beijing.volces.com/api/coding/v3',
      VITE_TTS_BASE_URL: 'https://api.xiaomimimo.com/v1',
    })
    expect(p['/__proxy/chat']).toBeDefined()
    expect(p['/__proxy/tts']).toBeDefined()
    expect(p['/__proxy/chat'].target).toBe('https://ark.cn-beijing.volces.com')
    expect(p['/__proxy/chat'].secure).toBe(true)
    expect(p['/__proxy/tts'].secure).toBe(true)
    expect(
      p['/__proxy/chat'].rewrite('/__proxy/chat/chat/completions'),
    ).toBe('/api/coding/v3/chat/completions')
    expect(p['/__proxy/tts'].rewrite('/__proxy/tts/chat/completions')).toBe(
      '/v1/chat/completions',
    )
  })

  it('本地 HTTP 上游 secure 为 false（Ollama 等）', () => {
    const p = buildViteProxyFromEnv({
      VITE_CHAT_BASE_URL: 'http://127.0.0.1:11434/v1',
      VITE_TTS_BASE_URL: 'http://127.0.0.1:11434/v1',
    })
    expect(p['/__proxy/chat'].secure).toBe(false)
    expect(p['/__proxy/tts']).toBeUndefined()
  })

  it('OPENAI 同一 Base 只注册 chat 代理', () => {
    const p = buildViteProxyFromEnv({
      VITE_OPENAI_BASE_URL: 'https://api.openai.com/v1',
      VITE_CHAT_BASE_URL: 'https://api.openai.com/v1',
      VITE_TTS_BASE_URL: 'https://api.openai.com/v1',
    })
    expect(p['/__proxy/chat']).toBeDefined()
    expect(p['/__proxy/tts']).toBeUndefined()
    expect(p['/__proxy/dashscope']).toBeDefined()
  })

  it('未配置 Chat 时仍注册 DashScope 代理（默认北京域名）', () => {
    const p = buildViteProxyFromEnv({})
    expect(p['/__proxy/dashscope']?.target).toBe('https://dashscope.aliyuncs.com')
  })
})
