declare module 'subset-font' {
  export interface SubsetFontOptions {
    targetFormat?: 'sfnt' | 'truetype' | 'woff' | 'woff2'
    preserveNameIds?: number[]
    keepFeatures?: string[]
    variationAxes?: Record<string, number | { min?: number; max?: number; default?: number }>
    keepAllGlyphs?: boolean
    noLayoutClosure?: boolean
    glyphNames?: boolean
    noHinting?: boolean
    notdefOutline?: boolean
    dropTables?: string[]
  }

  export default function subsetFont(
    buffer: Uint8Array,
    text?: string | null,
    options?: SubsetFontOptions,
  ): Promise<Buffer>
}
