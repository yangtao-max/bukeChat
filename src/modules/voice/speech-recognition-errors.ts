/**
 * Web Speech API：`SpeechRecognitionErrorEvent.error` 常见取值因浏览器而异。
 * Chrome 等在「网络」类错误时会报 `network`（云端识别服务不可达等）。
 *
 * @returns `'ignore'` 表示无需向用户展示提示（如用户主动 abort）
 */
export function hintForBrowserSpeechError(code: string): 'ignore' | string {
  const c = code.trim() || 'unknown'
  if (c === 'aborted') return 'ignore'

  const map: Record<string, string> = {
    'not-allowed': '麦克风或语音识别权限被拒绝。',
    'no-speech': '没听清，请靠近麦克风再试。',
    network:
      '浏览器内置语音识别通常要访问云端（例如 Chrome 使用 Google 语音服务）。当前环境可能无法访问该服务，因而报「网络」错误。可在侧栏设置 → 语音识别 Tab 改为「阿里云百炼多模态转写」，或检查网络/代理后再试。',
    'audio-capture': '无法访问麦克风。',
    'service-not-allowed': '系统或浏览器策略禁止使用语音识别服务。',
    'bad-grammar': '语音识别语法无效，可刷新页面后重试。',
    'language-not-supported':
      '当前浏览器不支持所选识别语言，请在设置里更换「语言」后再试。',
  }

  return map[c] ?? `语音识别：${c}`
}
