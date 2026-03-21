import { playRandomTtsFiller } from '../../lib/tts-filler'
import { splitTextProgressive, type TtsChunkMode } from '../../lib/tts-chunks'
import type { LipSyncOutput } from '../../types/lipsync'
import { fetchTtsAudio, type TtsFetchParams } from './tts-fetch'
import type { TtsChunkMeta } from './tts-types'

export type SpeakChunkedOptions = {
  text: string
  lipSync: LipSyncOutput
  getAudioContext: () => AudioContext
  ttsChunkMode: TtsChunkMode
  ttsMaxChunkCount: number
  ttsFirstChunkMaxChars: number
  ttsSecondChunkMaxChars: number
  ttsConcurrentRequests: number
  ttsFillerEnabled: boolean
  ttsFetch: Omit<TtsFetchParams, 'text' | 'chunkMeta'>
  onChunk?: (index: number, total: number) => void
}

/**
 * 按配置分块请求 TTS，可选垫音，经口型接口顺序播放。
 */
export async function speakChunked(options: SpeakChunkedOptions): Promise<void> {
  const {
    text,
    lipSync,
    getAudioContext,
    ttsChunkMode,
    ttsMaxChunkCount,
    ttsFirstChunkMaxChars,
    ttsSecondChunkMaxChars,
    ttsConcurrentRequests,
    ttsFillerEnabled,
    ttsFetch,
    onChunk,
  } = options

  const chunks =
    ttsChunkMode === 'whole'
      ? [text.trim()].filter(Boolean)
      : splitTextProgressive(
          text,
          ttsMaxChunkCount,
          ttsFirstChunkMaxChars,
          ttsSecondChunkMaxChars,
        )
  if (chunks.length === 0) return

  const ctx = getAudioContext()
  if (ctx.state === 'suspended') await ctx.resume()

  const n = chunks.length
  const chunkMeta = (i: number): TtsChunkMeta => ({
    index: i + 1,
    total: n,
  })
  const pipeline = ttsChunkMode === 'whole' ? 1 : ttsConcurrentRequests
  const inflight: Array<Promise<ArrayBuffer> | null> = Array.from(
    { length: n },
    () => null,
  )
  const ensureStarted = (idx: number) => {
    if (idx < 0 || idx >= n || inflight[idx]) return
    inflight[idx] = fetchTtsAudio({
      ...ttsFetch,
      text: chunks[idx]!,
      chunkMeta: chunkMeta(idx),
    })
  }
  for (let j = 0; j < Math.min(pipeline, n); j++) ensureStarted(j)

  if (ttsFillerEnabled) {
    await playRandomTtsFiller(lipSync, ctx)
  }

  for (let i = 0; i < n; i++) {
    onChunk?.(i + 1, n)
    ensureStarted(i)
    const audioBytes = await inflight[i]!
    ensureStarted(i + pipeline)
    let audioBuffer: AudioBuffer
    try {
      audioBuffer = await ctx.decodeAudioData(audioBytes.slice(0))
    } catch {
      throw new Error(
        '浏览器无法解码 TTS 返回的音频（可尝试在设置中调整 TTS 模型或格式）。',
      )
    }
    lipSync.reset()
    await lipSync.play(audioBuffer)
  }
}
