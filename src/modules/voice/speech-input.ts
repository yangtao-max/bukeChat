import type { SpeechInputMode } from '../../lib/runtime-config'
import { transcribeAudioWithDashscope } from './dashscope-multimodal'
import { hintForBrowserSpeechError } from './speech-recognition-errors'

type SpeechRecognitionConstructor = new () => SpeechRecognition

export type SpeechInputRuntimeSlice = {
  speechInputMode: SpeechInputMode
  speechLang: string
  dashscopeApiKey: string
  chatApiKey: string
  dashscopeBase: string
  dashscopeAudioModel: string
}

export type SpeechInputOptions = {
  micBtn: HTMLButtonElement
  inputEl: HTMLInputElement
  setHint: (text: string) => void
  isBusy: () => boolean
  dev: boolean
  devProxy: boolean
  onFinalText: (text: string) => void
  /** 语音识别相关配置（可由 getRuntimeConfig 封装传入） */
  getSpeechConfig: () => SpeechInputRuntimeSlice
}

function pickRecorderMime(): string | undefined {
  const cands = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
  ]
  for (const m of cands) {
    if (MediaRecorder.isTypeSupported(m)) return m
  }
  return undefined
}

export function initSpeechInput(opts: SpeechInputOptions): { reconfigure: () => void } {
  const {
    micBtn,
    inputEl,
    setHint,
    isBusy,
    dev,
    devProxy,
    onFinalText,
    getSpeechConfig,
  } = opts

  const win = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  const SpeechCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition

  function syncMicBtn() {
    const mode = getSpeechConfig().speechInputMode
    micBtn.disabled = mode === 'browser' && !SpeechCtor
  }

  let recognition: SpeechRecognition | null = null
  let holding = false
  let pendingBrowserSubmit = false
  let mediaStream: MediaStream | null = null
  let mediaRecorder: MediaRecorder | null = null
  let recordChunks: Blob[] = []

  function effectiveMode() {
    return getSpeechConfig().speechInputMode
  }

  function setupBrowserRecognition() {
    recognition?.abort()
    recognition = null
    if (!SpeechCtor) return

    const r = new SpeechCtor()
    r.interimResults = true
    r.continuous = true

    r.onresult = (ev: SpeechRecognitionEvent) => {
      let interim = ''
      let final = ''
      for (let i = 0; i < ev.results.length; i++) {
        const piece = ev.results[i]?.[0]?.transcript ?? ''
        if (ev.results[i].isFinal) final += piece
        else interim += piece
      }
      const show = (final || interim).trim()
      if (show) inputEl.value = show
    }

    r.onerror = (ev: Event) => {
      micBtn.classList.remove('listening')
      pendingBrowserSubmit = false
      const code =
        'error' in ev && typeof (ev as { error?: string }).error === 'string'
          ? (ev as { error: string }).error
          : 'unknown'
      const hint = hintForBrowserSpeechError(code)
      if (hint === 'ignore') return
      setHint(hint)
    }

    r.onend = () => {
      micBtn.classList.remove('listening')
      if (pendingBrowserSubmit) {
        pendingBrowserSubmit = false
        const said = inputEl.value.trim()
        if (said) onFinalText(said)
        else setHint('未识别到内容，请再说一次。')
      }
    }

    recognition = r
  }

  function stopMedia() {
    mediaRecorder = null
    recordChunks = []
    if (mediaStream) {
      for (const t of mediaStream.getTracks()) t.stop()
      mediaStream = null
    }
  }

  async function startDashscopeCapture() {
    const cfg = getSpeechConfig()
    const key =
      cfg.dashscopeApiKey.trim() || cfg.chatApiKey.trim()
    if (!key) {
      setHint('请配置百炼 Key（或对话 API Key）后再用云端语音识别。')
      return
    }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
        video: false,
      })
    } catch {
      setHint('无法打开麦克风（权限或设备）。')
      return
    }

    const mime = pickRecorderMime()
    try {
      mediaRecorder = mime
        ? new MediaRecorder(mediaStream, { mimeType: mime })
        : new MediaRecorder(mediaStream)
    } catch {
      stopMedia()
      setHint('当前浏览器无法用 MediaRecorder 录音。')
      return
    }

    recordChunks = []
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordChunks.push(e.data)
    }
    mediaRecorder.start(120)
    micBtn.classList.add('listening')
    setHint('录音中…松开发送。')
  }

  async function finishDashscopeCapture() {
    const rec = mediaRecorder
    micBtn.classList.remove('listening')

    if (!rec || rec.state === 'inactive') {
      stopMedia()
      return
    }

    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve()
      rec.stop()
    })

    const blob = new Blob(recordChunks, { type: rec.mimeType || 'audio/webm' })
    stopMedia()

    if (!blob.size) {
      setHint('录音过短，未采集到音频。')
      return
    }

    const cfg = getSpeechConfig()
    const key =
      cfg.dashscopeApiKey.trim() || cfg.chatApiKey.trim()
    try {
      setHint('正在上传百炼转写…')
      const text = await transcribeAudioWithDashscope({
        audioBlob: blob,
        apiKey: key,
        dashscopeBase: cfg.dashscopeBase,
        model: cfg.dashscopeAudioModel,
        dev,
        devProxy,
      })
      const t = text.trim()
      inputEl.value = t
      if (t) onFinalText(t)
      else setHint('转写结果为空。')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setHint(msg)
    }
  }

  function startHold() {
    if (isBusy() || micBtn.disabled) return
    holding = true
    micBtn.classList.add('listening')

    if (effectiveMode() === 'dashscope') {
      void startDashscopeCapture()
      return
    }

    if (!SpeechCtor) {
      holding = false
      micBtn.classList.remove('listening')
      return
    }

    if (!recognition) setupBrowserRecognition()
    if (!recognition) {
      holding = false
      micBtn.classList.remove('listening')
      return
    }

    recognition.lang = getSpeechConfig().speechLang
    inputEl.value = ''
    setHint('聆听中…松开发送。')
    try {
      try {
        recognition.abort()
      } catch {
        /* not running */
      }
      recognition.start()
    } catch {
      micBtn.classList.remove('listening')
      holding = false
      setHint('无法启动语音识别，请稍后再试。')
    }
  }

  function endHold() {
    if (!holding) return
    holding = false

    if (effectiveMode() === 'dashscope') {
      void finishDashscopeCapture()
      return
    }

    if (recognition) {
      pendingBrowserSubmit = true
      try {
        recognition.stop()
      } catch {
        pendingBrowserSubmit = false
        micBtn.classList.remove('listening')
        const said = inputEl.value.trim()
        if (said) onFinalText(said)
        else setHint('未识别到内容，请再说一次。')
      }
    }
  }

  micBtn.addEventListener('pointerdown', (e) => {
    if (isBusy() || micBtn.disabled) return
    e.preventDefault()
    try {
      micBtn.setPointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
    startHold()
  })

  micBtn.addEventListener('pointerup', () => {
    endHold()
  })

  micBtn.addEventListener('pointercancel', () => {
    endHold()
  })

  function reconfigure() {
    pendingBrowserSubmit = false
    setupBrowserRecognition()
    if (recognition) recognition.lang = getSpeechConfig().speechLang
    syncMicBtn()
  }

  if (SpeechCtor) setupBrowserRecognition()
  syncMicBtn()

  return { reconfigure }
}
