export function stripPngExtension(fileName: string): string {
  return fileName.trim().replace(/\.png$/i, '')
}

export function suggestOutputStem(skinFileName: string, capeFileName: string): string {
  const capeStem = stripPngExtension(capeFileName) || 'Cape'
  const skinStem = stripPngExtension(skinFileName) || 'Skin'
  const skinPrefix = /^skin([_-])/i.exec(skinStem)
  if (skinPrefix) {
    return `${skinPrefix[0]}${capeStem}`
  }
  return `${skinStem}_${capeStem}`
}

export function normalizeOutputStem(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/\.png$/i, '')
    // eslint-disable-next-line no-control-regex -- 文件名需要过滤控制字符
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .slice(0, 96)
  return cleaned || fallback
}
