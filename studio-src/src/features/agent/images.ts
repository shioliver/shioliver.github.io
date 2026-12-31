/* 给 Agent 用的图片：压缩、提取特征、生成发给模型的小图 */
import { loadImage, prepareImage, type PreparedImage } from '@/lib/image';

export interface ImageFeatures {
  aspect: number;
  transparentRatio: number;
  brightness: number;
  dominant: string;
}
export interface AgentImage extends PreparedImage {
  features: ImageFeatures;
}
const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

export function analyze(im: HTMLImageElement): ImageFeatures {
  const S = 48;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  const aspect = im.naturalHeight ? Math.round((im.naturalWidth / im.naturalHeight) * 100) / 100 : 1;
  if (!g) return { aspect, transparentRatio: 0, brightness: 0.5, dominant: '#888888' };
  g.drawImage(im, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data;
  let tr = 0, r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 40) {
      tr++;
      continue;
    }
    r += d[i];
    gg += d[i + 1];
    b += d[i + 2];
    n++;
  }
  n = Math.max(1, n);
  return {
    aspect,
    transparentRatio: Math.round((tr / (S * S)) * 100) / 100,
    brightness: Math.round(((r + gg + b) / (3 * 255 * n)) * 100) / 100,
    dominant: '#' + hex(r / n) + hex(gg / n) + hex(b / n),
  };
}

export async function prepareAgentImage(file: File): Promise<AgentImage> {
  const p = await prepareImage(file, 1024);
  const im = await loadImage(p.dataUrl);
  return { ...p, features: analyze(im) };
}

/** 发给模型的图片：白底 JPEG，最长边 max */
export async function modelImage(src: string, max: number): Promise<string> {
  const im = await loadImage(src);
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * k));
  c.height = Math.max(1, Math.round(im.naturalHeight * k));
  const g = c.getContext('2d');
  if (!g) return src;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
