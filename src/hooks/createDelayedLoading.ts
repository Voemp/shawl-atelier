import { createEffect, createMemo, createSignal } from 'solid-js'

const LOADING_DELAY_MS = 300

// 连续加载可传布尔值，需要区分先后请求时传标识，结束时传 null。
export function createDelayedLoading(source: () => boolean | string | null) {
  const request = createMemo(source)
  const [visible, setVisible] = createSignal<boolean>(() => {
    request()
    return false
  })

  createEffect(request, (current) => {
    const timer = current ? setTimeout(() => setVisible(true), LOADING_DELAY_MS) : undefined
    return () => clearTimeout(timer)
  })

  return visible
}
