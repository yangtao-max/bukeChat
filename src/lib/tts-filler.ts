import type { MotionSync } from 'live2d-motionsync'

/** public 目录资源，需带 Vite `base`（子路径部署时不能写死 `/` 开头） */
function publicAssetUrl(pathFromRoot: string): string {
  const base = import.meta.env.BASE_URL ?? '/'
  const root = pathFromRoot.startsWith('/') ? pathFromRoot : `/${pathFromRoot}`
  if (base === '/' || base === '') return root
  const b = base.endsWith('/') ? base.slice(0, -1) : base
  return `${b}${root}`
}

const FILLER_BASENAMES = ['hao', 'xiangxiang', 'hum'] as const
const FILLER_EXTENSIONS = ['.wav', '.mp3'] as const

function buildFillerCandidates(): string[] {
  const out: string[] = []
  for (const name of FILLER_BASENAMES) {
    for (const ext of FILLER_EXTENSIONS) {
      out.push(publicAssetUrl(`/audio/tts-fillers/${name}${ext}`))
    }
  }
  return out
}

/**
 * 随机选一条垫音并通过口型同步播放；在已发起 TTS 预取后调用，利用播放时间换首包。
 * @returns 是否成功播到至少一条
 */
export async function playRandomTtsFiller(
  motionSync: MotionSync,
  audioCtx: AudioContext,
): Promise<boolean> {
  const order = [...buildFillerCandidates()].sort(() => Math.random() - 0.5)
  for (const url of order) {
    try {
      const res = await fetch(url)
      if (!res.ok) continue
      const bytes = await res.arrayBuffer()
      let buf: AudioBuffer
      try {
        buf = await audioCtx.decodeAudioData(bytes.slice(0))
      } catch {
        continue
      }
      if (buf.duration <= 0) continue
      motionSync.reset()
      await motionSync.play(buf)
      return true
    } catch {
      continue
    }
  }
  return false
}
