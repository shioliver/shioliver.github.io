/* 我的素材：跨项目复用的素材库（保存在本机） */
import type { Asset } from '@/types/scene';
import { kv } from './kv';
import { newId } from '@/features/scene/normalize';

export interface LibItem extends Asset { savedAt: string; folder: string }
const K = 'my-assets';
export const listLibrary = async () => (await kv.get<LibItem[]>(K)) || [];
export async function saveToLibrary(a: Asset, folder = '') {
  const list = await listLibrary();
  if (list.some((x) => x.hash === a.hash)) return false;
  await kv.set(K, [{ ...a, id: newId('lib'), savedAt: new Date().toISOString(), folder }, ...list].slice(0, 500));
  return true;
}
export async function removeFromLibrary(id: string) {
  await kv.set(K, (await listLibrary()).filter((x) => x.id !== id));
}
export async function setLibraryFolder(id: string, folder: string) {
  await kv.set(K, (await listLibrary()).map((x) => (x.id === id ? { ...x, folder: folder.trim() } : x)));
}
/** 放进当前场景用的素材副本（换一个场景内 id） */
export const toSceneAsset = (x: LibItem): Asset => ({ id: newId('a'), name: x.name, src: x.src, w: x.w, h: x.h, hash: x.hash, size: x.size, kind: x.kind });
