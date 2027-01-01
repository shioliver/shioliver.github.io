/* 文本 / 二进制 / base64 互转，以及素材的文件类型（发布到网站、项目同步共用） */
export function bytesToB64(bytes: Uint8Array) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export const utf8ToB64 = (s: string) => bytesToB64(new TextEncoder().encode(s));
export function b64ToBytes(b64: string) {
  const bin = atob(b64.replace(/\s/g, ''));
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}
export const b64ToUtf8 = (b64: string) => new TextDecoder().decode(b64ToBytes(b64));

/** MIME 类型 → 文件扩展名 */
export const MIME_EXT: Record<string, string> = {
  'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/aac': 'aac',
  'model/gltf-binary': 'glb', 'model/gltf+json': 'gltf',
};
/** 扩展名 → MIME 类型 */
export const extToMime = (ext: string) => Object.entries(MIME_EXT).find(([, e]) => e === ext)?.[0] || 'application/octet-stream';
/** 素材的扩展名：先看 MIME，再按素材种类兜底 */
export function extOfAsset(kind: string | undefined, mime: string) {
  const m = (mime || '').split(';')[0].trim();
  if (MIME_EXT[m]) return MIME_EXT[m];
  return kind === 'model' ? 'glb' : kind === 'video' ? 'mp4' : kind === 'audio' ? 'mp3' : kind === 'gif' ? 'gif' : 'png';
}
