/**
 * 生成占位 WAV（带极弱底噪，避免部分浏览器把「全零 PCM」判成 duration=0）。
 * 时长：hao < xiangxiang < hum，便于替换为「好 / 我想想 / 嗯～」真录音。
 * 运行：node scripts/generate-tts-filler-wavs.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')
const dir = path.join(root, 'public/audio/tts-fillers')

/** 秒；越长越能为 TTS 预取争取时间 */
const FILES = [
  { name: 'hao', durationSec: 0.75 },
  { name: 'xiangxiang', durationSec: 1.1 },
  { name: 'hum', durationSec: 1.45 },
]

function writeLowNoiseWav(filePath, durationSec) {
  const sampleRate = 44100
  const numSamples = Math.max(1, Math.floor(sampleRate * durationSec))
  const dataSize = numSamples * 2
  const buf = Buffer.alloc(44 + dataSize)

  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + dataSize, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sampleRate, 24)
  buf.writeUInt32LE(sampleRate * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(dataSize, 40)

  const dataOffset = 44
  for (let i = 0; i < numSamples; i++) {
    const v = ((i * 17) % 11) - 5
    buf.writeInt16LE(v, dataOffset + i * 2)
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, buf)
}

for (const { name, durationSec } of FILES) {
  writeLowNoiseWav(path.join(dir, `${name}.wav`), durationSec)
}
console.log(
  'Wrote filler WAVs to public/audio/tts-fillers/ (replace with real voice clips).',
)
