/// <reference lib="dom" />

import { afterEach, expect, it, vi } from 'vitest'

import { captureGalleryFocus } from '../src/hooks/galleryFocus'

afterEach(() => vi.unstubAllGlobals())

function setup() {
  class Control {
    isConnected = true
    readonly inGallery: boolean
    constructor(inGallery: boolean) {
      this.inGallery = inGallery
    }
    closest(selector: string) {
      return this.inGallery && selector === '[aria-labelledby="cape-gallery-title"]' ? this : null
    }
    focus() {
      page.activeElement = this
    }
  }

  const body = new Control(false)
  const page = { body, activeElement: body }
  vi.stubGlobal('HTMLElement', Control)
  vi.stubGlobal('document', page)
  return { page, tile: new Control(true), otherTile: new Control(true), input: new Control(false) }
}

it('图库换位导致焦点落到 body 时恢复原控件，保留未选中项的焦点', () => {
  const { page, tile, otherTile } = setup()
  tile.focus()
  otherTile.focus()
  const restore = captureGalleryFocus()
  page.body.focus()
  restore?.()
  expect(page.activeElement).toBe(otherTile)
})

it('重试后已经移到其他控件的焦点不被抢走', () => {
  const { page, tile, input } = setup()
  tile.focus()
  const restore = captureGalleryFocus()
  input.focus()
  restore?.()
  expect(page.activeElement).toBe(input)
})

it('只恢复仍在页面中的图库控件', () => {
  const { page, tile, input } = setup()
  input.focus()
  expect(captureGalleryFocus()).toBeNull()
  tile.focus()
  const restore = captureGalleryFocus()
  tile.isConnected = false
  page.body.focus()
  restore?.()
  expect(page.activeElement).toBe(page.body)
})
