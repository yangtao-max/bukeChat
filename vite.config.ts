import { spawnSync } from 'node:child_process'
import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { buildViteProxyFromEnv } from './src/lib/api-url.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const envDir = resolve(__dirname)

function ensureTtsFillerWavs() {
  const script = resolve(__dirname, 'scripts/generate-tts-filler-wavs.mjs')
  try {
    spawnSync(process.execPath, [script], {
      cwd: __dirname,
      stdio: 'pipe',
    })
  } catch {
    /* 无脚本或失败时不阻塞 dev/build */
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, 'VITE_')
  const proxy = buildViteProxyFromEnv(env)

  if (mode === 'development' && Object.keys(proxy).length === 0) {
    const hasKey =
      env.VITE_CHAT_API_KEY ||
      env.VITE_TTS_API_KEY ||
      env.VITE_OPENAI_API_KEY
    if (hasKey) {
      console.warn(
        '[vite] 未从 .env 解析到 VITE_CHAT_BASE_URL / VITE_TTS_BASE_URL，开发代理未启用；' +
          '若页面请求 /__proxy/* 将 404。请检查 envDir 与变量前缀 VITE_。',
      )
    }
  }

  return {
    envDir,
    server: {
      proxy,
    },
    plugins: [
      {
        name: 'ensure-tts-filler-wavs',
        buildStart() {
          ensureTtsFillerWavs()
        },
        configureServer() {
          ensureTtsFillerWavs()
        },
      },
    ],
  }
})
