/**
 * 从 live2d-motionSync 文档示例下载 Kei Vowels Pro（Q 版、含 MotionSync3）
 * 运行: node scripts/download-kei-model.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DEST = join(ROOT, 'public/models/kei_vowels_pro')
const BASE =
  'https://cdn.jsdelivr.net/gh/liyao1520/live2d-motionSync@main/docs/public/models/kei_vowels_pro'

const files = [
  'kei_vowels_pro.model3.json',
  'kei_vowels_pro.motionsync3.json',
  'kei_vowels_pro.moc3',
  'kei_vowels_pro.cdi3.json',
  'kei_vowels_pro.physics3.json',
  'kei_vowels_pro.2048/texture_00.png',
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
  console.log('Done. Model:', '/models/kei_vowels_pro/kei_vowels_pro.model3.json')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
