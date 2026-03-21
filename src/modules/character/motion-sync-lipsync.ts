import type { MotionSync } from 'live2d-motionsync'
import type { LipSyncOutput } from '../../types/lipsync'

export function createLipSyncFromMotionSync(motionSync: MotionSync): LipSyncOutput {
  return {
    reset: () => motionSync.reset(),
    play: (audio) => motionSync.play(audio),
  }
}
