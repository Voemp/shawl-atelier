import { hasPngSignature } from 'fast-png'

// 8 字节签名后必须是长度为 13 的 IHDR。这里只预读宽高，完整性由解码器校验。
export function readPngSize(bytes: Uint8Array) {
  if (bytes.byteLength < 33 || !hasPngSignature(bytes)) return null
  const header = new DataView(bytes.buffer, bytes.byteOffset, 33)
  if (header.getUint32(8) !== 13 || header.getUint32(12) !== 0x49484452) return null
  return { width: header.getUint32(16), height: header.getUint32(20) }
}
