/**
 * 读取项目根目录 .env，测试火山 Coding 对话与小米 MiMo TTS。
 * 若 HTTPS 失败，可先执行：unset HTTP_PROXY HTTPS_PROXY ALL_PROXY
 */
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const envPath = join(ROOT, '.env')

function loadEnv() {
  if (!existsSync(envPath)) {
    console.error('缺少 .env，请复制 .env.example')
    process.exit(1)
  }
  const env = {}
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '')
  }
  return env
}

async function main() {
  for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy'])
    delete process.env[k]

  const e = loadEnv()
  const chatUrl = `${e.VITE_CHAT_BASE_URL?.replace(/\/$/, '')}/chat/completions`
  const ttsUrl = `${e.VITE_TTS_BASE_URL?.replace(/\/$/, '')}/chat/completions`

  console.log('--- LLM (Volcano Coding) ---')
  const cr = await fetch(chatUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${e.VITE_CHAT_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: e.VITE_CHAT_MODEL || 'ark-code-latest',
      messages: [{ role: 'user', content: '只回复两个字：你好' }],
      max_tokens: 32,
    }),
  })
  const ctext = await cr.text()
  if (!cr.ok) {
    console.error('HTTP', cr.status, ctext.slice(0, 400))
    process.exitCode = 1
  } else {
    const j = JSON.parse(ctext)
    console.log('HTTP', cr.status, '→', j.choices?.[0]?.message?.content ?? j)
  }

  console.log('\n--- TTS (MiMo mimo-v2-tts) ---')
  const tr = await fetch(ttsUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${e.VITE_TTS_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: e.VITE_TTS_MODEL || 'mimo-v2-tts',
      messages: [{ role: 'assistant', content: '语音合成测试，你好。' }],
    }),
  })
  const ttext = await tr.text()
  if (!tr.ok) {
    console.error('HTTP', tr.status, ttext.slice(0, 400))
    process.exitCode = 1
    return
  }
  const tj = JSON.parse(ttext)
  const b64 = tj.choices?.[0]?.message?.audio?.data
  if (!b64) {
    console.error('无 audio.data', Object.keys(tj))
    process.exitCode = 1
    return
  }
  const buf = Buffer.from(b64, 'base64')
  console.log('HTTP', tr.status, '→ WAV 字节', buf.length, '头', buf.subarray(0, 4).toString('ascii'))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
