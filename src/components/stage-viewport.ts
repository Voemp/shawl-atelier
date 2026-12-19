import type { SkinViewer } from 'skinview3d'

type StageViewer = Pick<
  SkinViewer,
  'canvas' | 'disposed' | 'animation' | 'renderPaused' | 'width' | 'height' | 'render' | 'setSize'
> & {
  readonly controls: {
    addEventListener(type: 'change', listener: () => void): void
    removeEventListener(type: 'change', listener: () => void): void
  }
}

type CameraMove = (progress: number) => void

export function observeStage(viewer: StageViewer, mount: HTMLElement) {
  const { canvas, controls } = viewer
  let visibilityState: 'offscreen' | 'visible' | 'disconnected' = 'offscreen'
  let contextLost = false
  let frame: number | null = null
  let tween: { start: number; move: CameraMove } | null = null

  const canRender = () =>
    visibilityState === 'visible' && !document.hidden && !contextLost && !viewer.disposed
  const draw = (now: number) => {
    if (!canRender()) {
      frame = null
      return
    }
    if (tween) {
      const progress = Math.min(1, Math.max(0, now - tween.start) / 220)
      tween.move(progress)
      if (progress === 1) tween = null
      // 相机回调可能同步暂停试穿台并取消当前帧。
      if (frame === null) return
    }
    // 动作播放时由 SkinViewer 自己绘制。相机更新同步触发的 change 也并入当前帧。
    if (viewer.renderPaused) viewer.render()
    frame = tween ? requestAnimationFrame(draw) : null
  }
  const update = (reason: 'refresh' | 'resize') => {
    const visible = canRender()
    const paused = !visible || viewer.animation === null
    if (!viewer.disposed && viewer.renderPaused !== paused) viewer.renderPaused = paused
    // 重设画布会清空当前帧，动作播放时也必须在浏览器合成前补画。保留相机过渡的下一帧。
    if (visible && reason === 'resize') viewer.render()
    if (visible && (tween || (paused && reason === 'refresh'))) {
      frame ??= requestAnimationFrame(draw)
    } else if (frame !== null) {
      cancelAnimationFrame(frame)
      frame = null
    }
  }
  const refresh = () => update('refresh')
  const setTween = (move: CameraMove | null) => {
    if (visibilityState === 'disconnected') return
    tween = move ? { move, start: performance.now() } : null
    if (move) refresh()
  }
  const onContextLost = () => {
    contextLost = true
    refresh()
  }
  const onContextRestored = () => {
    contextLost = false
    refresh()
  }

  // match-device 在 DPR 变化时会重设画布像素尺寸，即使容器的 CSS 尺寸没有变化。
  const pixels = new MutationObserver(() => update('resize'))
  const size = new ResizeObserver(() => {
    if (visibilityState === 'disconnected' || viewer.disposed) return
    const { clientWidth: width, clientHeight: height } = mount
    if (!width || !height) return
    if (viewer.width === width && viewer.height === height) return
    viewer.setSize(width, height)
    // setSize 写入的宽高已在这里处理，不再通过像素观察器补画一次。
    pixels.takeRecords()
    update('resize')
  })
  const visibility = new IntersectionObserver((entries) => {
    // 切换手机与桌面布局时，试穿台可能在同一批通知里先移出、再移回屏幕。
    const latest = entries.at(-1)
    if (!latest || visibilityState === 'disconnected') return
    visibilityState = latest.isIntersecting ? 'visible' : 'offscreen'
    refresh()
  })
  size.observe(mount)
  pixels.observe(canvas, { attributeFilter: ['width', 'height'] })
  visibility.observe(mount)
  controls.addEventListener('change', refresh)
  document.addEventListener('visibilitychange', refresh)
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)

  const disconnect = () => {
    visibilityState = 'disconnected'
    tween = null
    refresh()
    size.disconnect()
    pixels.disconnect()
    visibility.disconnect()
    controls.removeEventListener('change', refresh)
    document.removeEventListener('visibilitychange', refresh)
    canvas.removeEventListener('webglcontextlost', onContextLost)
    canvas.removeEventListener('webglcontextrestored', onContextRestored)
  }
  return { refresh, setTween, disconnect }
}
