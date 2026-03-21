export { transcribeAudioWithDashscope, extractMultimodalAssistantText } from './dashscope-multimodal'
export { hintForBrowserSpeechError } from './speech-recognition-errors'
export {
  initSpeechInput,
  type SpeechInputOptions,
  type SpeechInputRuntimeSlice,
} from './speech-input'
export { fetchTtsAudio, type TtsFetchParams } from './tts-fetch'
export { speakChunked, type SpeakChunkedOptions } from './speak-chunked'
export type { TtsChunkMeta, TtsDebugEntry } from './tts-types'
