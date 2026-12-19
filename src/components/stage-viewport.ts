import type { SkinViewer } from 'skinview3d'

type StageViewer = Pick<
  SkinViewer,
  'disposed' | 'renderPaused' | 'width' | 'height' | 'render' | 'setSize'
>

export function observeStage(viewer: StageViewer, mount: HTMLElement) {
  const size = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = mount
    if (viewer.disposed || !width || !height) return
    if (viewer.width === width && viewer.height === height) return
    viewer.setSize(width, height)
    if (!viewer.renderPaused) viewer.render()
  })
  const visibility = new IntersectionObserver((entries) => {
    // 切换手机与桌面布局时，试穿台可能在同一批通知里先移出、再移回屏幕。
    const latest = entries.at(-1)
    if (latest && !viewer.disposed) viewer.renderPaused = !latest.isIntersecting
  })
  size.observe(mount)
  visibility.observe(mount)
  return () => {
    size.disconnect()
    visibility.disconnect()
  }
}
