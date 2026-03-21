import { describe, expect, it } from 'vitest'
import { parseLive2dViewport } from './live2d-viewport'

describe('parseLive2dViewport', () => {
  it('默认 480×640', () => {
    expect(parseLive2dViewport({})).toEqual({ width: 480, height: 640 })
  })
  it('尊重 env，过小回退', () => {
    expect(
      parseLive2dViewport({
        VITE_LIVE2D_VIEW_WIDTH: '600',
        VITE_LIVE2D_VIEW_HEIGHT: '800',
      }),
    ).toEqual({ width: 600, height: 800 })
    expect(parseLive2dViewport({ VITE_LIVE2D_VIEW_WIDTH: '100' })).toEqual({
      width: 480,
      height: 640,
    })
  })
})
