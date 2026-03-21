/**
 * 对话 / TTS 请求 URL 与 Vite 开发代理配置（纯函数，便于单测）
 */

export type ParsedApiBase = { target: string; pathPrefix: string }

export function joinApi(base: string, path: string): string {
  const b = base.replace(/\/$/, '')
  const p = path.startsWith('/') ? path : `/${path}`
  return `${b}${p}`
}

export function parseApiBase(raw: string): ParsedApiBase | null {
  const s = raw.trim().replace(/\/$/, '')
  if (!s) return null
  try {
    const u = new URL(s.startsWith('http') ? s : `https://${s}`)
    let pathPrefix = (u.pathname || '/').replace(/\/$/, '')
    if (pathPrefix === '/') pathPrefix = ''
    return { target: u.origin, pathPrefix }
  } catch {
    return null
  }
}

/** Vite 传给 rewrite 的 path（含 query），转成上游 pathname+query */
export function rewriteProxyPath(
  routePrefix: string,
  parsed: ParsedApiBase,
  reqPath: string,
): string {
  const normalized = reqPath.startsWith('/') ? reqPath : `/${reqPath}`
  const rest = normalized.slice(routePrefix.length) || '/'
  const suffix = rest.startsWith('/') ? rest : `/${rest}`
  if (!parsed.pathPrefix) return suffix
  return `${parsed.pathPrefix}${suffix}`
}

export function sameChatTtsBase(chatBase: string, ttsBase: string): boolean {
  const a = chatBase.replace(/\/$/, '')
  const b = ttsBase.replace(/\/$/, '')
  return Boolean(a && b && a === b)
}

export function resolveChatFetchUrl(options: {
  apiPath: string
  chatBase: string
  dev: boolean
  devProxy: boolean
}): string {
  const { apiPath, chatBase, dev, devProxy } = options
  if (dev && devProxy && chatBase) {
    return joinApi('/__proxy/chat', apiPath)
  }
  return joinApi(chatBase, apiPath)
}

/** DashScope 原生多模态（语音理解等），路径固定 */
export const DASHSCOPE_MULTIMODAL_API_PATH =
  '/api/v1/services/aigc/multimodal-generation/generation'

export function resolveDashscopeFetchUrl(options: {
  dashscopeBase: string
  dev: boolean
  devProxy: boolean
}): string {
  const { dashscopeBase, dev, devProxy } = options
  const b = dashscopeBase.replace(/\/$/, '')
  if (dev && devProxy && b) {
    return joinApi('/__proxy/dashscope', DASHSCOPE_MULTIMODAL_API_PATH)
  }
  return joinApi(b, DASHSCOPE_MULTIMODAL_API_PATH)
}

export function resolveTtsFetchUrl(options: {
  apiPath: string
  chatBase: string
  ttsBase: string
  dev: boolean
  devProxy: boolean
}): string {
  const { apiPath, chatBase, ttsBase, dev, devProxy } = options
  if (!dev || !devProxy || !ttsBase) {
    return joinApi(ttsBase, apiPath)
  }
  if (sameChatTtsBase(chatBase, ttsBase)) {
    return joinApi('/__proxy/chat', apiPath)
  }
  return joinApi('/__proxy/tts', apiPath)
}

export type ViteDevProxyEntry = {
  target: string
  changeOrigin: boolean
  secure: boolean
  rewrite: (path: string) => string
}

export function buildViteProxyFromEnv(
  env: Record<string, string | undefined>,
): Record<string, ViteDevProxyEntry> {
  const chatRaw =
    env.VITE_CHAT_BASE_URL || env.VITE_OPENAI_BASE_URL || ''
  const ttsRaw =
    env.VITE_TTS_BASE_URL ||
    env.VITE_OPENAI_BASE_URL ||
    env.VITE_CHAT_BASE_URL ||
    ''
  const dashscopeRaw =
    env.VITE_DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com'

  const chatParsed = parseApiBase(chatRaw)
  const ttsParsed = parseApiBase(ttsRaw)
  const dashscopeParsed = parseApiBase(dashscopeRaw)
  const sameOriginPath =
    chatParsed &&
    ttsParsed &&
    chatParsed.target === ttsParsed.target &&
    chatParsed.pathPrefix === ttsParsed.pathPrefix

  const proxy: Record<string, ViteDevProxyEntry> = {}

  if (chatParsed) {
    const prefix = '/__proxy/chat'
    proxy[prefix] = {
      target: chatParsed.target,
      changeOrigin: true,
      secure: chatParsed.target.startsWith('https:'),
      rewrite: (path: string) => rewriteProxyPath(prefix, chatParsed, path),
    }
  }

  if (ttsParsed && !sameOriginPath) {
    const prefix = '/__proxy/tts'
    proxy[prefix] = {
      target: ttsParsed.target,
      changeOrigin: true,
      secure: ttsParsed.target.startsWith('https:'),
      rewrite: (path: string) => rewriteProxyPath(prefix, ttsParsed, path),
    }
  }

  if (dashscopeParsed) {
    const prefix = '/__proxy/dashscope'
    proxy[prefix] = {
      target: dashscopeParsed.target,
      changeOrigin: true,
      secure: dashscopeParsed.target.startsWith('https:'),
      rewrite: (path: string) => rewriteProxyPath(prefix, dashscopeParsed, path),
    }
  }

  return proxy
}
