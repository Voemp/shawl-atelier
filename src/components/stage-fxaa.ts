interface FxaaMaterial {
  fragmentShader: string
  needsUpdate: boolean
}

// FXAA 着色器用 -100 的采样偏移跳过 mipmap，D3D 会把越界偏移裁剪为 -16 并输出编译警告。
// 合成通道的离屏纹理没有 mipmap，把偏移改为 0 不会改变采样结果。
const OUT_OF_RANGE_BIAS = '-100.0'

export function fixFxaaShader(viewer: { readonly fxaaPass: { readonly material: FxaaMaterial } }) {
  const { material } = viewer.fxaaPass
  if (!material.fragmentShader.includes(OUT_OF_RANGE_BIAS)) return
  material.fragmentShader = material.fragmentShader.replaceAll(OUT_OF_RANGE_BIAS, '0.0')
  material.needsUpdate = true
}
