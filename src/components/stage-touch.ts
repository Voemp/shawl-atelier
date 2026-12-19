type Gesture = { kind: 'pending'; x: number; y: number } | { kind: 'scroll' } | { kind: 'orbit' }

function moveGesture(gesture: Gesture, point: Pick<PointerEvent, 'clientX' | 'clientY'>): Gesture {
  if (gesture.kind !== 'pending') return gesture
  const dx = Math.abs(point.clientX - gesture.x)
  const dy = Math.abs(point.clientY - gesture.y)
  if (Math.max(dx, dy) < 8) return gesture
  return dx > dy ? { kind: 'orbit' } : { kind: 'scroll' }
}

export function bindStageGestures(canvas: HTMLCanvasElement, onOrbit: () => void) {
  let gesture: Gesture | null = null
  const start = (event: PointerEvent) => {
    gesture =
      event.pointerType === 'touch' && event.isPrimary
        ? { kind: 'pending', x: event.clientX, y: event.clientY }
        : { kind: 'orbit' }
  }
  const move = (event: PointerEvent) => {
    if (!gesture || !event.buttons) return
    gesture = moveGesture(gesture, event)
    if (gesture.kind !== 'orbit') {
      // 浏览器接管纵滑前仍会发送 pointermove，先拦住 OrbitControls，保留原生滚动。
      event.stopImmediatePropagation()
      return
    }
    gesture = null
    onOrbit()
  }
  const end = () => {
    gesture = null
  }

  canvas.addEventListener('pointerdown', start)
  canvas.addEventListener('pointermove', move, true)
  canvas.addEventListener('lostpointercapture', end)
  canvas.addEventListener('wheel', onOrbit, { passive: true })
  return () => {
    canvas.removeEventListener('pointerdown', start)
    canvas.removeEventListener('pointermove', move, true)
    canvas.removeEventListener('lostpointercapture', end)
    canvas.removeEventListener('wheel', onOrbit)
  }
}
