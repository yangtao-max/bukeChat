export type TtsChunkMeta = { index: number; total: number }

export type TtsDebugEntry = {
  kind: 'tts'
  method: string
  url: string
  requestBody: unknown
  status?: number
  ok: boolean
  durationMs: number
  responseSummary?: string
  errorMessage?: string
  extra?: string
}
