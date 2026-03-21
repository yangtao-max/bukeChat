/** Live2D 舞台逻辑像素（与 Pixi 渲染尺寸一致，不随侧栏/窗口拉伸） */
export function parseLive2dViewport(e: Record<string, string | undefined>): {
  width: number
  height: number
} {
  const w = parseInt(String(e.VITE_LIVE2D_VIEW_WIDTH ?? '480'), 10)
  const h = parseInt(String(e.VITE_LIVE2D_VIEW_HEIGHT ?? '640'), 10)
  return {
    width: Number.isFinite(w) && w >= 240 ? w : 480,
    height: Number.isFinite(h) && h >= 240 ? h : 640,
  }
}
