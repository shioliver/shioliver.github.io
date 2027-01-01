/* 发布版本历史：每次发布保存一份完整快照（保存在本机，最多 15 个） */
import type { Scene } from '@/types/scene';
import { kv } from './kv';

export interface VersionItem { version: number; at: string; note: string; name: string; objects: number; scene: Scene }
const K = (id: string) => `versions:${id}`;
const MAX = 15;

export const listVersions = async (sceneId: string) => (await kv.get<VersionItem[]>(K(sceneId))) || [];
export async function saveVersion(scene: Scene, version: number, note: string) {
  const list = await listVersions(scene.id);
  const item: VersionItem = { version, at: new Date().toISOString(), note: note.trim(), name: scene.settings.name, objects: scene.objects.length, scene: JSON.parse(JSON.stringify(scene)) };
  await kv.set(K(scene.id), [item, ...list.filter((v) => v.version !== version)].slice(0, MAX));
}

/** 和当前草稿比较：新增、删除、修改了哪些物体，讲解和设置有没有变 */
export function diffScenes(cur: Scene, old: Scene) {
  const mo = new Map(old.objects.map((o) => [o.id, o]));
  const mc = new Map(cur.objects.map((o) => [o.id, o]));
  const added = cur.objects.filter((o) => !mo.has(o.id)).map((o) => o.name);
  const removed = old.objects.filter((o) => !mc.has(o.id)).map((o) => o.name);
  const changed = cur.objects.filter((o) => mo.has(o.id) && JSON.stringify(o) !== JSON.stringify(mo.get(o.id))).map((o) => o.name);
  return {
    added, removed, changed,
    narration: JSON.stringify(cur.narration) !== JSON.stringify(old.narration),
    settings: JSON.stringify({ ...cur.settings, project: '' }) !== JSON.stringify({ ...old.settings, project: '' }),
    target: cur.target.asset !== old.target.asset,
  };
}

/** 访问密码转成 SHA-256，发布文件里不保存明文 */
export async function hashPassword(pw: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ar-studio:' + pw));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export type AccessState = 'open' | 'password' | 'notStarted' | 'ended';
export function accessState(a: Scene['settings']['access'], unlocked: boolean): AccessState {
  const now = Date.now();
  if (a.start && now < new Date(a.start).getTime()) return 'notStarted';
  if (a.end && now > new Date(a.end).getTime()) return 'ended';
  if (a.pwHash && !unlocked) return 'password';
  return 'open';
}
