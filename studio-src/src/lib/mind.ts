import { loadImage } from './image';

/** 在浏览器里把一张或多张识别图编译成 MindAR 识别数据（.mind），每张约 10~60 秒 */
export async function compileMindTargets(imageUrls: string[], onProgress?: (p: number) => void): Promise<Uint8Array> {
  const { Compiler } = await import('@/vendor/mindar/mindar-image.prod.js');
  const imgs = await Promise.all(imageUrls.map((u) => loadImage(u)));
  const c = new Compiler();
  await c.compileImageTargets(imgs, (p: number) => onProgress?.(p));
  const data = await c.exportData();
  return new Uint8Array(data);
}
export const compileMindTarget = (imageUrl: string, onProgress?: (p: number) => void) => compileMindTargets([imageUrl], onProgress);
