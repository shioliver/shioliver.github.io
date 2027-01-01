import { describe, expect, it } from 'vitest';
import { api } from '@/api';
import { createProject, deleteProject, listProjects, listTombstones, listTrash, moveSceneToProject, moveToTrash, purgeTrash, renameProject, restoreFromTrash } from '@/lib/projects';
import { makeScene } from './helpers';

describe('项目分区与回收站（演示数据模式）', () => {
  it('新建、改名项目，把场景移进去', async () => {
    const p = await createProject('测试项目');
    await renameProject(p.id, '新名字');
    expect((await listProjects()).find((x) => x.id === p.id)?.name).toBe('新名字');
    const s = await api.createScene({ name: '场景一', scene: makeScene() });
    await moveSceneToProject(s.id, p.id);
    expect((await api.listScenes()).find((x) => x.id === s.id)?.project).toBe(p.id);
  });
  it('删除项目：里面的场景回到未分类，不会被删除', async () => {
    const p = await createProject('要删的项目');
    const s = await api.createScene({ name: '场景二', scene: makeScene() });
    await moveSceneToProject(s.id, p.id);
    await deleteProject(p.id);
    const row = (await api.listScenes()).find((x) => x.id === s.id);
    expect(row).toBeDefined();
    expect(row!.project).toBe('');
  });
  it('删除场景进回收站，可以恢复，并留下同步用的删除记录', async () => {
    const s = await api.createScene({ name: '场景三', scene: makeScene() });
    await moveToTrash(s.id);
    expect((await api.listScenes()).some((x) => x.id === s.id)).toBe(false);
    expect((await listTrash()).some((x) => x.id === s.id)).toBe(true);
    expect((await listTombstones())[s.id]).toBeTruthy();
    await restoreFromTrash(s.id);
    expect((await api.listScenes()).some((x) => x.id === s.id)).toBe(true);
    expect((await listTrash()).some((x) => x.id === s.id)).toBe(false);
    expect((await listTombstones())[s.id]).toBeUndefined();
  });
  it('彻底删除', async () => {
    const s = await api.createScene({ name: '场景四', scene: makeScene() });
    await moveToTrash(s.id);
    await purgeTrash(s.id);
    expect((await listTrash()).some((x) => x.id === s.id)).toBe(false);
  });
});
