import type { Scene } from '@/types/scene';
import { kv } from '@/lib/kv';
import { compileMindTarget } from '@/lib/mind';

/** 识别数据：优先用发布时生成的 mindUrl；没有就在手机上现场生成一次并缓存 */
export async function resolveTargetSrc(scene: Scene, onProgress: (p: number) => void): Promise<string> {
  const ta = scene.assets[scene.target.asset];
  if (!ta) throw new Error('no-target');
  if (scene.target.mindUrl && scene.target.mindHash === ta.hash) return scene.target.mindUrl;
  const key = 'mind:' + ta.hash;
  const cached = await kv.get<Uint8Array>(key);
  if (cached) return URL.createObjectURL(new Blob([cached]));
  const bytes = await compileMindTarget(ta.src, onProgress);
  await kv.set(key, bytes);
  return URL.createObjectURL(new Blob([bytes]));
}
