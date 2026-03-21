export function networkErrorHint(original: unknown): Error {
  if (original instanceof TypeError && String(original.message).includes('fetch')) {
    return new Error(
      '网络请求失败（多为浏览器跨域 CORS）。请用 npm run dev 启动，勿直接打开 dist；若已用 dev 仍失败，检查 .env 与侧栏「API」里 Chat/TTS Base 是否一致并已重启 dev。',
    )
  }
  return original instanceof Error ? original : new Error(String(original))
}
