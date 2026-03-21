/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CHAT_BASE_URL?: string
  readonly VITE_CHAT_API_KEY?: string
  readonly VITE_CHAT_MODEL?: string
  readonly VITE_TTS_BASE_URL?: string
  readonly VITE_TTS_API_KEY?: string
  readonly VITE_TTS_MODEL?: string
  readonly VITE_TTS_VOICE?: string
  readonly VITE_TTS_FORMAT?: string
  readonly VITE_TTS_MODE?: string
  /** 设为 false 可关闭开发代理（浏览器将直连 API，易被 CORS 拦截） */
  readonly VITE_DEV_PROXY?: string
  readonly VITE_OPENAI_API_KEY?: string
  readonly VITE_OPENAI_BASE_URL?: string
  readonly VITE_OPENAI_MODEL?: string
  readonly VITE_MODEL_URL?: string
  readonly VITE_MOTIONSYNC_URL?: string
  /** kei-vowels-pro | kei-basic | custom-env（与侧栏「卡通形象」一致） */
  readonly VITE_CHARACTER_PRESET?: string
  readonly VITE_LIVE2D_FOCUS_FACE_Y?: string
  readonly VITE_LIVE2D_FOCUS_FACE_X?: string
  /** Live2D 画布逻辑宽（像素），不随侧栏拉伸 */
  readonly VITE_LIVE2D_VIEW_WIDTH?: string
  /** Live2D 画布逻辑高（像素） */
  readonly VITE_LIVE2D_VIEW_HEIGHT?: string
  /** TTS 分块：whole | sentence | aggressive */
  readonly VITE_TTS_CHUNK_MODE?: string
  /** aggressive 子块最大字数，约 32–400 */
  readonly VITE_TTS_CHUNK_MAX_CHARS?: string
  /** 多段 TTS 时并行请求数 1–3，默认 3 */
  readonly VITE_TTS_CONCURRENT_REQUESTS?: string
  /** 第 1 段 TTS 最大字数，约 12–48，默认 24 */
  readonly VITE_TTS_FIRST_CHUNK_MAX_CHARS?: string
  /** 第 2 段最大字数（第 3 段为剩余），随首段下限抬高，默认 88 */
  readonly VITE_TTS_SECOND_CHUNK_MAX_CHARS?: string
  /** 设为 false 关闭垫语气音 */
  readonly VITE_TTS_FILLER?: string
  /** 单次回复最多几段 TTS（1–3），超出合并 */
  readonly VITE_TTS_MAX_CHUNKS?: string
  readonly VITE_SPEECH_LANG?: string
  readonly VITE_SPEECH_INPUT_MODE?: string
  readonly VITE_DASHSCOPE_BASE_URL?: string
  readonly VITE_DASHSCOPE_API_KEY?: string
  readonly VITE_DASHSCOPE_AUDIO_MODEL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare global {
  interface Window {
    PIXI: typeof import('pixi.js')
    Live2DCubismCore?: unknown
  }
}

export {}
