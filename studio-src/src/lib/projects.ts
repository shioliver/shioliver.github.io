/* 项目分区与回收站（保存在本机，并随 GitHub 同步） */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '@/api';
import type { Scene } from '@/types/scene';
import { kv } from './kv';
import { newId, normalizeScene } from '@/features/scene/normalize';

export interface Project { id: string; name: string; createdAt: string; updatedAt: string }
export interface TrashItem { id: string; name: string; thumbnail: string; deletedAt: string; scene: Scene }

const PK = 'projects', TK = 'trash';
const TRASH_DAYS = 30;

export const listProjects = async () => (await kv.get<Project[]>(PK)) || [];
export async function saveProjects(list: Project[]) {
  await kv.set(PK, list);
  markDirty();
}
export async function createProject(name: string) {
  const now = new Date().toISOString();
  const p: Project = { id: newId('prj'), name: name.trim() || '新项目', createdAt: now, updatedAt: now };
  await saveProjects([...(await listProjects()), p]);
  return p;
}
export async function renameProject(id: string, name: string) {
  await saveProjects((await listProjects()).map((p) => (p.id === id ? { ...p, name: name.trim() || p.name, updatedAt: new Date().toISOString() } : p)));
}
/** 删除项目：里面的场景变成“未分类”，不会被删除 */
export async function deleteProject(id: string) {
  await saveProjects((await listProjects()).filter((p) => p.id !== id));
  for (const s of await api.listScenes()) {
    if (s.project === id) await moveSceneToProject(s.id, '');
  }
}
export async function moveSceneToProject(sceneId: string, projectId: string) {
  const s = await api.getScene(sceneId);
  await api.saveScene({ ...s, settings: { ...s.settings, project: projectId } });
}

/* ---------- 回收站 ---------- */
export async function listTrash(): Promise<TrashItem[]> {
  const all = (await kv.get<TrashItem[]>(TK)) || [];
  const keep = all.filter((t) => Date.now() - new Date(t.deletedAt).getTime() < TRASH_DAYS * 864e5);
  if (keep.length !== all.length) await kv.set(TK, keep);
  return keep;
}
export async function moveToTrash(id: string) {
  const s = await api.getScene(id);
  const item: TrashItem = { id, name: s.settings.name, thumbnail: s.assets[s.target.asset]?.src || '', deletedAt: new Date().toISOString(), scene: s };
  await kv.set(TK, [item, ...(await listTrash()).filter((t) => t.id !== id)]);
  await api.deleteScene(id);
  await addTombstone(id);
  markDirty();
  return item;
}
export async function restoreFromTrash(id: string) {
  const list = await listTrash();
  const t = list.find((x) => x.id === id);
  if (!t) return;
  await api.saveScene(normalizeScene({ ...t.scene, updatedAt: new Date().toISOString() }));
  await kv.set(TK, list.filter((x) => x.id !== id));
  await removeTombstone(id);
  markDirty();
}
export async function purgeTrash(id?: string) {
  await kv.set(TK, id ? (await listTrash()).filter((x) => x.id !== id) : []);
}
export const trashDays = TRASH_DAYS;

/* ---------- 删除记录（同步时告诉其他设备这个场景已删除） ---------- */
const DK = 'tombstones';
export const listTombstones = async () => (await kv.get<Record<string, string>>(DK)) || {};
async function addTombstone(id: string) {
  await kv.set(DK, { ...(await listTombstones()), [id]: new Date().toISOString() });
}
async function removeTombstone(id: string) {
  const t = await listTombstones();
  delete t[id];
  await kv.set(DK, t);
}

/* ---------- 工作台当前所在分区 ---------- */
export type Zone = 'recent' | 'unsorted' | 'templates' | 'published' | 'trash' | `p:${string}`;
export const useWorkbenchStore = create<{ zone: Zone; setZone: (z: Zone) => void }>()(
  persist((set) => ({ zone: 'recent', setZone: (zone) => set({ zone }) }), { name: 'ar-studio-zone' }),
);
/** 当前分区对应的项目 id（新建的场景放进这里） */
export const zoneProject = (z: Zone) => (z.startsWith('p:') ? z.slice(2) : '');

/* ---------- 有改动时通知同步模块 ---------- */
let dirtyCb: (() => void) | null = null;
export const onDirty = (cb: () => void) => {
  dirtyCb = cb;
};
export const markDirty = () => dirtyCb?.();
