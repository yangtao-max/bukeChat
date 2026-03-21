/**
 * 口型输出抽象：TTS 分块播放与垫音只依赖此接口，不依赖 Live2D / MotionSync 具体类型。
 */
export interface LipSyncOutput {
  reset(): void
  play(audio: AudioBuffer): Promise<void>
}
