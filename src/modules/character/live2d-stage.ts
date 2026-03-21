import * as PIXI from 'pixi.js'
import { Live2DModel } from 'pixi-live2d-display/cubism4'
import { MotionSync } from 'live2d-motionsync'
import { resolveCharacterAssetUrls } from '../../config/character-presets'
import { parseLive2dViewport } from '../../lib/live2d-viewport'
import type { LipSyncOutput } from '../../types/lipsync'
import { createLipSyncFromMotionSync } from './motion-sync-lipsync'

function envRatio(
  env: Record<string, string | undefined>,
  key: string,
  fallback: number,
): number {
  const v = env[key]
  if (v === undefined || v === '') return fallback
  const n = parseFloat(String(v))
  return Number.isFinite(n) ? n : fallback
}

let pixiApp: PIXI.Application | null = null

export function teardownLive2dStage(): void {
  if (pixiApp) {
    pixiApp.destroy(false, {
      children: true,
      texture: true,
      baseTexture: true,
    })
    pixiApp = null
  }
}

function recreateLive2dCanvas(stageWrap: HTMLElement): HTMLCanvasElement {
  const old = stageWrap.querySelector<HTMLCanvasElement>('#live2d-canvas')
  if (!old) {
    throw new Error('缺少 #live2d-canvas')
  }
  const canvas = document.createElement('canvas')
  canvas.id = 'live2d-canvas'
  canvas.setAttribute('aria-label', 'Live2D 角色')
  old.replaceWith(canvas)
  return canvas
}

export type BootLive2dOptions = {
  modelUrl: string
  motionsyncUrl: string
  canvas: HTMLCanvasElement
  viteEnv: Record<string, string | undefined>
}

export async function bootLive2d(
  opts: BootLive2dOptions,
): Promise<{ motionSync: MotionSync }> {
  const { modelUrl, motionsyncUrl, canvas, viteEnv } = opts
  if (!window.Live2DCubismCore) {
    throw new Error('未加载 Live2D Cubism Core（检查 /vendor/live2dcubismcore.min.js）')
  }

  const focusY = envRatio(viteEnv, 'VITE_LIVE2D_FOCUS_FACE_Y', 0.2)
  const focusX = envRatio(viteEnv, 'VITE_LIVE2D_FOCUS_FACE_X', 0)

  const { width: viewW, height: viewH } = parseLive2dViewport(viteEnv)
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const app = new PIXI.Application({
    view: canvas,
    width: viewW,
    height: viewH,
    resolution: dpr,
    autoDensity: true,
    backgroundAlpha: 0,
    antialias: true,
  })

  try {
    const model = await Live2DModel.from(modelUrl, {
      autoInteract: false,
    })
    model.interactive = false
    model.rotation = 0
    model.skew.set(0, 0)

    model.anchor.set(0.5, 0.5)
    const scale = Math.min(
      (viewW * 0.92) / model.width,
      (viewH * 0.92) / model.height,
      1.4,
    )
    model.scale.set(scale)
    model.position.set(viewW / 2, viewH * 0.55)

    app.stage.addChild(model)

    const focusGlobal = new PIXI.Point()
    function focusForward() {
      model.rotation = 0
      model.skew.set(0, 0)
      model.toGlobal(
        new PIXI.Point(
          model.width * focusX,
          -model.height * focusY,
        ),
        focusGlobal,
      )
      model.focus(focusGlobal.x, focusGlobal.y, true)
    }
    focusForward()

    const internal = model.internalModel
    if (!internal) throw new Error('模型未就绪（缺少 internalModel）')

    const motionSync = new MotionSync(internal)
    await motionSync.loadMotionSyncFromUrl(motionsyncUrl)

    pixiApp = app
    return { motionSync }
  } catch (err) {
    app.destroy(false, {
      children: true,
      texture: true,
      baseTexture: true,
    })
    throw err
  }
}

export type MountLive2dFromPresetOptions = {
  stageWrap: HTMLElement
  setStageStatus: (text: string) => void
  viteEnv: Record<string, string | undefined>
  presetId: string
  envModelUrl?: string
  envMotionsyncUrl?: string
}

/**
 * 加载预设角色；失败时清空 status 并附带下载提示抛出。
 */
export async function mountLive2dFromPreset(
  opts: MountLive2dFromPresetOptions,
): Promise<LipSyncOutput> {
  const {
    stageWrap,
    setStageStatus,
    viteEnv,
    presetId,
    envModelUrl,
    envMotionsyncUrl,
  } = opts
  const { modelUrl, motionsyncUrl } = resolveCharacterAssetUrls({
    presetId,
    envModelUrl,
    envMotionsyncUrl,
  })
  teardownLive2dStage()
  const canvas = recreateLive2dCanvas(stageWrap)
  await new Promise<void>((r) => {
    requestAnimationFrame(() => r())
  })
  setStageStatus('正在加载 Live2D…')
  try {
    const { motionSync } = await bootLive2d({
      modelUrl,
      motionsyncUrl,
      canvas,
      viteEnv,
    })
    setStageStatus('')
    return createLipSyncFromMotionSync(motionSync)
  } catch (e) {
    setStageStatus('')
    const hint =
      `未能加载：${modelUrl}。若选 Kei Basic 请先执行 npm run download-model-basic；` +
      `选 Kei Vowels Pro 请执行 npm run download-model。`
    throw e instanceof Error ? new Error(`${e.message} ${hint}`) : e
  }
}
