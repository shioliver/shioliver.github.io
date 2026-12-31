import { loadImage } from './image';

/** 在浏览器里把识别图编译成 MindAR 识别数据（.mind），10~60 秒 */
export async function compileMindTarget(imageUrl: string, onProgress?: (p: number) => void): Promise<Uint8Array> {
  const { Compiler } = await import('@/vendor/mindar/mindar-image.prod.js');
  const img = await loadImage(imageUrl);
  const c = new Compiler();
  await c.compileImageTargets([img], (p: number) => onProgress?.(p));
  const data = await c.exportData();
  return new Uint8Array(data);
}
