import { expect, it } from 'vitest'

import { fixFxaaShader } from '../src/components/stage-fxaa'

const shader = `#define FxaaTexTop(t, p) texture2D(t, p, -100.0)
#define FxaaTexOff(t, p, o, r) texture2D(t, p + (o * r), -100.0)`

function setup(fragmentShader: string) {
  const material = { fragmentShader, needsUpdate: false }
  const viewer = { fxaaPass: { material } }
  return { material, viewer }
}

it('把 FXAA 越界采样偏移改为 0，保留其余着色器内容', () => {
  const { material, viewer } = setup(shader)
  fixFxaaShader(viewer)
  expect(material.fragmentShader).toBe(
    `#define FxaaTexTop(t, p) texture2D(t, p, 0.0)
#define FxaaTexOff(t, p, o, r) texture2D(t, p + (o * r), 0.0)`,
  )
  expect(material.needsUpdate).toBe(true)
})

it('已修正的 FXAA 着色器不会重复更新材质', () => {
  const fixed = shader.replaceAll('-100.0', '0.0')
  const { material, viewer } = setup(fixed)
  fixFxaaShader(viewer)
  expect(material.fragmentShader).toBe(fixed)
  expect(material.needsUpdate).toBe(false)
})
