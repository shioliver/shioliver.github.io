export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('图片加载失败'));
    im.src = url;
  });
}

export function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(b);
  });
}

/** 快速字符串哈希（FNV-1a，长字符串抽样） */
export function hashString(s: string) {
  let h = 2166136261 >>> 0;
  const step = Math.max(1, Math.floor(s.length / 20000));
  for (let i = 0; i < s.length; i += step) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36) + s.length.toString(36);
}

export interface PreparedImage {
  blob: Blob;
  dataUrl: string;
  name: string;
  w: number;
  h: number;
  hash: string;
}

/** 上传前压缩：最长边不超过 max；透明图保持 PNG */
export async function prepareImage(file: File, max = 1024, forceJpeg = false): Promise<PreparedImage> {
  const src = await blobToDataUrl(file);
  const im = await loadImage(src);
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const w = Math.max(1, Math.round(im.naturalWidth * k));
  const h = Math.max(1, Math.round(im.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(im, 0, 0, w, h);
  const png = !forceJpeg && /png|webp|gif/.test(file.type);
  const type = png ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('压缩失败'))), type, 0.88));
  const dataUrl = await blobToDataUrl(blob);
  return { blob, dataUrl, name: file.name.replace(/\.[^.]+$/, ''), w, h, hash: hashString(dataUrl) };
}
