/**
 * 从 Live2D CubismWebMotionSyncComponents 示例下载 Kei_basic（含 MotionSync3）
 * 运行: node scripts/download-kei-basic-model.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DEST = join(ROOT, 'public/models/kei_basic')
const BASE =
  'https://cdn.jsdelivr.net/gh/Live2D/CubismWebMotionSyncComponents@develop/Samples/Resources/Kei_basic'

const files = [
  'Kei_basic.model3.json',
  'Kei_basic.motionsync3.json',
  'Kei_basic.moc3',
  'Kei_basic.cdi3.json',
  'Kei_basic.physics3.json',
  'Kei_basic.2048/texture_00.png',
  'motions/01_kei_en.motion3.json',
  'motions/01_kei_jp.motion3.json',
  'motions/01_kei_ko.motion3.json',
  'motions/01_kei_zh.motion3.json',
  'sounds/01_kei_en.wav',
  'sounds/01_kei_jp.wav',
  'sounds/01_kei_ko.wav',
  'sounds/01_kei_zh.wav',
]

async function main() {
  for (const f of files) {
    const url = `${BASE}/${f}`
    const out = join(DEST, f)
    await mkdir(dirname(out), { recursive: true })
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${url} -> ${res.status}`)
    const buf = Buffer.from(await res.arrayBuffer())
    await writeFile(out, buf)
    console.log('saved', f, `(${buf.length} bytes)`)
  }
  console.log('Done. Model:', '/models/kei_basic/Kei_basic.model3.json')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
