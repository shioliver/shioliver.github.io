import type { Scene } from '@/types/scene';
import { kv } from '@/lib/kv';
import { compileMindTargets } from '@/lib/mind';

/** 识别数据：优先用发布时生成的文件；没有就在手机上现场生成一次并缓存 */
export async function resolveTargetSrc(scene: Scene, onProgress: (p: number) => void): Promise<string> {
  const ta = scene.assets[scene.target.asset];
  if (!ta) throw new Error('no-target');
  if (scene.target.mindUrl && scene.target.mindHash === ta.hash) return scene.target.mindUrl;
  return compileCached([ta.src], [ta.hash], onProgress);
}

/** 合集：多张识别图合成一份识别数据 */
export async function resolveCollectionTarget(scenes: Scene[], mindUrl: string, onProgress: (p: number) => void): Promise<string> {
  if (mindUrl) return mindUrl;
  const tas = scenes.map((s) => s.assets[s.target.asset]);
  if (tas.some((a) => !a)) throw new Error('no-target');
  return compileCached(tas.map((a) => a!.src), tas.map((a) => a!.hash), onProgress);
}

async function compileCached(srcs: string[], hashes: string[], onProgress: (p: number) => void) {
  const key = 'mind:' + hashes.join('+');
  const cached = await kv.get<Uint8Array>(key);
  if (cached) return URL.createObjectURL(new Blob([cached]));
  const bytes = await compileMindTargets(srcs, onProgress);
  await kv.set(key, bytes);
  return URL.createObjectURL(new Blob([bytes]));
}
