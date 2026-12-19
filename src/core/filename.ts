export function stripPngExtension(fileName: string): string {
  return fileName.trim().replace(/\.png$/i, '')
}

function cleanStem(raw: string): string {
  // eslint-disable-next-line no-control-regex -- 文件名需要过滤控制字符
  const safe = raw.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '')
  return stripPngExtension(safe)
    .trim()
    .replace(/[.\s]+$/u, '')
}

function limitStem(stem: string): string {
  // 沿用 96 个 UTF-16 码元的上限，同时在 255 字节内给 .png 留出空间。
  const { read } = new TextEncoder().encodeInto(stem, new Uint8Array(255 - 4))
  const end = Math.min(96, read)
  if (end === stem.length) return stem
  return stem
    .slice(0, end)
    .replace(/[\uD800-\uDBFF]$/u, '')
    .replace(/[._\s]+$/u, '')
}

// 内置款传系列原名和款式名，自定义款传「自定义」和用户上传的文件名。
export function suggestOutputStem(capeName: string, shawlName: string): string {
  const names = [capeName, shawlName]
    .map((name) => cleanStem(name).replace(/^(?:skin_\s*)+/i, ''))
    .filter(Boolean)
  return limitStem(['Skin', ...names].join('_'))
}

export function normalizeOutputStem(raw: string, fallback: string): string {
  // 建议名已去过一次扩展名，原名中其余的点和空格应保留。
  if (raw === fallback) return fallback
  return limitStem(cleanStem(raw).replace(/\s+/g, ' ')) || fallback
}
