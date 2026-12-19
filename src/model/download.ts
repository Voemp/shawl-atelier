export type DownloadFeedback =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saved' }
  | { readonly kind: 'error'; readonly message: string }

export function createDownloadFeedback(report: (state: DownloadFeedback) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined

  function dispose() {
    clearTimeout(timer)
    timer = undefined
  }

  function update(state: DownloadFeedback) {
    dispose()
    report(state)
    if (state.kind === 'saved') {
      timer = setTimeout(() => update({ kind: 'idle' }), 2400)
    }
  }

  return { update, dispose }
}
