/** whole：整段一次；sentence：按句切分；aggressive：句切分后超长再按标点/长度拆（首段更快，请求次数更多） */
export type TtsChunkMode = 'whole' | 'sentence' | 'aggressive'

export function normalizeTtsChunkMode(raw: string | undefined): TtsChunkMode {
  if (raw === 'sentence' || raw === 'aggressive' || raw === 'whole') return raw
  return 'whole'
}

function clampMaxChars(n: number): number {
  if (!Number.isFinite(n)) return 96
  return Math.min(400, Math.max(32, Math.floor(n)))
}

/** 首段 TTS 目标上限（字），略短可更快首包、略增请求次数 */
function clampFirstChunkTarget(n: number): number {
  if (!Number.isFinite(n)) return 24
  return Math.min(48, Math.max(12, Math.floor(n)))
}

/**
 * 在不超过 maxChars 的前提下尽量在逗号处断开。
 * @param minClamp 参与合成「有效上限」的下限，首段可用较小值（如 8）以允许短于 32 的首包。
 */
function subSplitLong(
  segment: string,
  maxChars: number,
  minClamp: number = 32,
): string[] {
  const max = Math.min(400, Math.max(minClamp, Math.floor(maxChars)))
  const t = segment.trim()
  if (t.length <= max) return t ? [t] : []

  const out: string[] = []
  let rest = t
  while (rest.length > max) {
    const slice = rest.slice(0, max)
    const breakAt = Math.max(
      slice.lastIndexOf('，'),
      slice.lastIndexOf(','),
      slice.lastIndexOf('、'),
      slice.lastIndexOf('；'),
      slice.lastIndexOf(';'),
      slice.lastIndexOf(' '),
    )
    const cut = breakAt > max * 0.35 ? breakAt + 1 : max
    const piece = rest.slice(0, cut).trim()
    if (piece) out.push(piece)
    rest = rest.slice(cut).trim()
  }
  if (rest) out.push(rest)
  return out
}

/**
 * 先按换行分段，再按句号/分号切；仅当上一段以强句末标点结尾时，合并 ≤3 字尾巴（如「…。第三」），
 * 避免把「换行后的短句」或「分号后的从句」误并到上一段。
 */
function splitSentences(text: string): string[] {
  const raw = text.trim()
  if (!raw) return []
  const lines = raw.split(/\n+/).map((s) => s.trim()).filter(Boolean)
  const out: string[] = []
  for (const line of lines) {
    const pieces = line
      .split(/(?<=[。！？!?；;])\s*/)
      .map((s) => s.trim().replace(/[；;]+\s*$/u, '').trim())
      .filter(Boolean)
    const merged: string[] = []
    for (const p of pieces) {
      if (!p) continue
      const prev = merged[merged.length - 1]
      const prevEndsStrong = prev ? /[。！？!?]$/.test(prev) : false
      if (
        merged.length > 0 &&
        p.length <= 3 &&
        prevEndsStrong &&
        prev.length + p.length + 1 <= 200
      ) {
        merged[merged.length - 1] += p
      } else {
        merged.push(p)
      }
    }
    if (merged.length) out.push(...merged)
    else out.push(line)
  }
  if (out.length === 0) return [raw]
  return out
}

export function splitTextForTts(
  text: string,
  mode: TtsChunkMode,
  maxChars: number,
  firstChunkMaxChars?: number,
): string[] {
  const t = text.trim()
  if (!t) return []
  if (mode === 'whole') return [t]

  const sentences = splitSentences(t)
  const mc = clampMaxChars(maxChars)
  /** 超过此长度的单条仍只做「一句」会拖慢首包与段间衔接，再按逗号/长度拆 */
  const longClauseThreshold = Math.max(72, mc + 8)

  let result: string[]

  if (mode === 'sentence') {
    const out: string[] = []
    for (const s of sentences) {
      if (s.length > longClauseThreshold) {
        out.push(...subSplitLong(s, mc))
      } else {
        out.push(s)
      }
    }
    result = out.length ? out : [t]
  } else {
    const out: string[] = []
    for (const s of sentences) {
      out.push(...subSplitLong(s, mc))
    }
    result = out.length ? out : [t]
  }

  if (firstChunkMaxChars !== undefined && result.length > 0) {
    const fc = clampFirstChunkTarget(firstChunkMaxChars)
    const head = result[0]!
    if (head.length > fc) {
      const headParts = subSplitLong(head, fc, 8)
      return [...headParts, ...result.slice(1)]
    }
  }
  return result
}

/**
 * 限制 TTS 请求段数：超出则按顺序合并相邻段（总次数 ≤ maxChunks）。
 */
export function capTtsChunkCount(chunks: string[], maxChunks: number): string[] {
  const cap = Math.floor(maxChunks)
  if (!Number.isFinite(cap) || cap < 1) return chunks
  const filtered = chunks.map((c) => c.trim()).filter(Boolean)
  if (filtered.length <= cap) return filtered
  const n = filtered.length
  const out: string[] = []
  const base = Math.floor(n / cap)
  let extra = n % cap
  let idx = 0
  for (let g = 0; g < cap; g++) {
    const take = base + (extra > 0 ? 1 : 0)
    if (extra > 0) extra--
    const piece = filtered.slice(idx, idx + take).join('')
    if (piece) out.push(piece)
    idx += take
  }
  return out.length ? out : filtered
}

const PROGRESSIVE_BREAK = new Set(
  '，。！？!?,；;、 \n\r\t'.split(''),
)

/** 在 [minLen, maxLen] 内从后往前找标点，否则硬切在 maxLen */
function findSoftCut(s: string, minLen: number, maxLen: number): number {
  const n = s.length
  if (n === 0) return 0
  const hi = Math.min(Math.max(1, maxLen), n)
  const lo = Math.min(Math.max(1, minLen), hi)
  for (let p = hi; p >= lo; p--) {
    if (PROGRESSIVE_BREAK.has(s[p - 1]!)) return p
  }
  return hi
}

/** 在 maxPos 之前找最近标点断点，否则 maxPos-1，不低于 lo（用于缩短第二段、拉长第三段） */
function findEarlierSoftCut(s: string, maxPos: number, lo: number): number {
  const end = Math.min(Math.max(lo + 1, maxPos), s.length)
  for (let p = end; p > lo; p--) {
    if (PROGRESSIVE_BREAK.has(s[p - 1]!)) return p
  }
  return Math.max(lo, end - 1)
}

/** 第二段至多占「第一段之后剩余」的比例，保证第三段更长、第二段 TTS 先完成 */
const PROGRESSIVE_SECOND_MAX_REMAINDER_RATIO = 0.32
const PROGRESSIVE_MIN_THIRD_CHARS = 10
/** 剩余足够长时，第三段至少比第二段多出的字数 */
const PROGRESSIVE_THIRD_LEAD_SECOND = 14

function clampProgressiveSecondMax(n: number, firstMax: number): number {
  if (!Number.isFinite(n)) return Math.min(200, Math.max(firstMax + 16, 80))
  return Math.min(280, Math.max(firstMax + 8, Math.floor(n)))
}

/**
 * 渐进分段：第 1 段最短（优先快出首包），第 2 段更长，第 3 段吃剩余（最长）。
 * 整段模式请在调用方单独处理。
 */
export function splitTextProgressive(
  text: string,
  maxChunks: number,
  firstMaxRaw: number,
  secondMaxRaw: number,
): string[] {
  const t = text.trim()
  if (!t) return []
  const cap = Math.min(3, Math.max(1, Math.floor(maxChunks)))
  const firstMax = clampFirstChunkTarget(firstMaxRaw)
  const secondMax = clampProgressiveSecondMax(secondMaxRaw, firstMax)

  if (cap === 1) return [t]

  const i1 = findSoftCut(t, 4, firstMax)
  const part1 = t.slice(0, i1).trim()
  const rest = t.slice(i1).trim()
  if (!part1 || !rest) return [t]

  if (cap === 2) return [part1, rest]

  const restLen = rest.length
  const lo2 = Math.max(
    4,
    Math.min(firstMax + 2, Math.floor(restLen * 0.1)),
  )
  const lo = Math.min(restLen, lo2)
  if (restLen < lo + PROGRESSIVE_MIN_THIRD_CHARS) return [part1, rest]

  const ratioCap = Math.floor(restLen * PROGRESSIVE_SECOND_MAX_REMAINDER_RATIO)
  const roomThird = restLen - PROGRESSIVE_MIN_THIRD_CHARS
  let hi = Math.min(secondMax, ratioCap, Math.max(1, roomThird))
  hi = Math.max(lo, hi)

  let i2 = findSoftCut(rest, lo, hi)
  let part2 = rest.slice(0, i2).trim()
  let part3 = rest.slice(i2).trim()
  if (!part2) return [part1, rest]

  const needAsymmetry = restLen >= 36
  while (i2 > lo && part2.length > 0 && part3.length > 0) {
    const okThird = part3.length >= PROGRESSIVE_MIN_THIRD_CHARS
    const okGap =
      !needAsymmetry ||
      part3.length >= part2.length + PROGRESSIVE_THIRD_LEAD_SECOND
    if (okThird && okGap) break
    const next = findEarlierSoftCut(rest, i2, lo)
    if (next >= i2) break
    i2 = next
    part2 = rest.slice(0, i2).trim()
    part3 = rest.slice(i2).trim()
  }

  if (!part2 || !part3) return [part1, rest]
  const out = [part1, part2, part3].filter((p) => p.length > 0)
  return out.length >= 2 ? out : [t]
}
