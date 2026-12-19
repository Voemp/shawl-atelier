export function captureGalleryFocus() {
  const focused = document.activeElement
  if (
    !(focused instanceof HTMLElement) ||
    !focused.closest('[aria-labelledby="cape-gallery-title"]')
  ) {
    return null
  }

  return () => {
    if (focused.isConnected && document.activeElement === document.body) focused.focus()
  }
}
