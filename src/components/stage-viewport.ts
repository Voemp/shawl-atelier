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

export function observeStage(viewer: StageViewer, mount: HTMLElement) {
  const { canvas, controls } = viewer
  let inView = false
  let contextLost = false
  let frame: number | null = null
  let tween: { start: number; move: (progress: number) => void } | null = null

  const draw = (now: number) => {
    if (tween) {
      const progress = Math.min(1, Math.max(0, now - tween.start) / 220)
      tween.move(progress)
      if (progress === 1) tween = null
    }
    // 动作播放时由 SkinViewer 自己绘制。相机更新同步触发的 change 也并入当前帧。
    if (viewer.renderPaused) viewer.render()
    frame = tween ? requestAnimationFrame(draw) : null
  }
  const refresh = () => {
    if (viewer.disposed) return
    const visible = inView && !document.hidden && !contextLost
    const paused = !visible || viewer.animation === null
    if (viewer.renderPaused !== paused) viewer.renderPaused = paused
    if (visible && (paused || tween)) {
      frame ??= requestAnimationFrame(draw)
    } else if (frame !== null) {
      cancelAnimationFrame(frame)
      frame = null
    }
  }
  const setTween = (move: ((progress: number) => void) | null) => {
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

  const size = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = mount
    if (viewer.disposed || !width || !height) return
    if (viewer.width === width && viewer.height === height) return
    viewer.setSize(width, height)
    refresh()
  })
  // match-device 在 DPR 变化时会重设画布像素尺寸，即使容器的 CSS 尺寸没有变化。
  const pixels = new MutationObserver(refresh)
  const visibility = new IntersectionObserver((entries) => {
    // 切换手机与桌面布局时，试穿台可能在同一批通知里先移出、再移回屏幕。
    const latest = entries.at(-1)
    if (!latest) return
    inView = latest.isIntersecting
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
    inView = false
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
