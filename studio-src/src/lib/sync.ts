/* =====================================================================
   GitHub 同步：把所有草稿、项目分区和删除记录存到一个 GitHub 仓库（建议私有），
   其他设备登录同一个仓库后自动拉取。
   仓库结构：
     studio-sync/index.json            清单：每个场景的更新时间、项目列表、删除记录
     studio-sync/scenes/<id>.json      场景（素材换成 assets/ 里的文件路径）
     studio-sync/assets/<hash>.<ext>   素材文件（按内容去重）
   冲突规则：同一个场景以更新时间较新的为准。
   ===================================================================== */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '@/api';
import type { Scene } from '@/types/scene';
import { normalizeScene } from '@/features/scene/normalize';
import { usePublishStore, type PublishConfig } from '@/stores/publish';
import { blobToDataUrl } from './image';
import { kv } from './kv';
import { bytesToB64, commitFiles, gh, type OutFile } from './publish';
import { listProjects, listTombstones, saveProjects, type Project } from './projects';

export interface SyncConfig { enabled: boolean; owner: string; repo: string; branch: string }
export const useSyncStore = create<SyncConfig & { patch: (p: Partial<SyncConfig>) => void }>()(
  persist((set) => ({ enabled: false, owner: 'shioliver', repo: 'ar-studio-data', branch: 'main', patch: (p) => set(p) }), { name: 'ar-studio-sync' }),
);
export type SyncStatus = { state: 'idle' | 'syncing' | 'ok' | 'error' | 'off'; at: string; text: string };
export const useSyncStatus = create<SyncStatus & { set: (p: Partial<SyncStatus>) => void }>()((set) => ({ state: 'idle', at: '', text: '', set: (p) => set(p) }));

const ROOT = 'studio-sync';
interface Manifest { version: 1; updatedAt: string; scenes: Record<string, string>; projects: Project[]; deleted: Record<string, string> }

function cfg(): PublishConfig | null {
  const s = useSyncStore.getState(), p = usePublishStore.getState();
  if (!s.enabled || !p.token || !s.owner || !s.repo) return null;
  return { owner: s.owner, repo: s.repo, branch: s.branch || 'main', dir: ROOT, token: p.token, remember: p.remember };
}
const encPath = (p: string) => p.split('/').map(encodeURIComponent).join('/');
function utf8ToB64(s: string) {
  return bytesToB64(new TextEncoder().encode(s));
}
function b64ToBytes(b64: string) {
  const bin = atob(b64.replace(/\s/g, ''));
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}
/** 读仓库里的文件（任意大小，走 git blob 接口） */
async function readFile(c: PublishConfig, path: string): Promise<Uint8Array | null> {
  try {
    const meta = await gh<{ sha?: string; content?: string; encoding?: string }>(c, 'GET', `/contents/${encPath(path)}?ref=${encodeURIComponent(c.branch)}`);
    if (meta.content && meta.encoding === 'base64') return b64ToBytes(meta.content);
    if (!meta.sha) return null;
    const blob = await gh<{ content: string }>(c, 'GET', `/git/blobs/${meta.sha}`);
    return b64ToBytes(blob.content);
  } catch (e) {
    if (e instanceof Error && /找不到/.test(e.message)) return null;
    throw e;
  }
}
async function readJson<T>(c: PublishConfig, path: string): Promise<T | null> {
  const b = await readFile(c, path);
  return b ? (JSON.parse(new TextDecoder().decode(b)) as T) : null;
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'model/gltf-binary': 'glb' };
async function srcBytes(src: string): Promise<{ bytes: Uint8Array; mime: string }> {
  const r = await fetch(src);
  const b = await r.blob();
  return { bytes: new Uint8Array(await b.arrayBuffer()), mime: (b.type || '').split(';')[0] };
}

/** 检查同步仓库是否可用 */
export async function checkSyncRepo() {
  const c = cfg();
  if (!c) throw new Error('请先打开同步，并在「网站发布」里填好 GitHub 令牌');
  const r = await gh<{ full_name: string; private: boolean; permissions?: { push?: boolean } }>(c, 'GET', '');
  if (r.permissions && r.permissions.push === false) throw new Error('令牌没有写入这个仓库的权限');
  return { name: r.full_name, private: r.private };
}

let running: Promise<void> | null = null;
/** 同步一次：先拉取其他设备的改动，再推送本机的改动 */
export function syncNow(reason = ''): Promise<void> {
  if (running) return running;
  running = doSync(reason).finally(() => {
    running = null;
  });
  return running;
}

async function doSync(_reason: string) {
  const st = useSyncStatus.getState();
  const c = cfg();
  if (!c) {
    st.set({ state: 'off', text: '未开启同步' });
    return;
  }
  st.set({ state: 'syncing', text: '正在同步…' });
  try {
    const remote = (await readJson<Manifest>(c, `${ROOT}/index.json`)) || { version: 1, updatedAt: '', scenes: {}, projects: [], deleted: {} };
    const local = await api.listScenes();
    const localMap = Object.fromEntries(local.map((s) => [s.id, s.updatedAt]));
    const tomb = await listTombstones();
    const deleted = { ...remote.deleted, ...tomb };
    let pulled = 0, pushed = 0;

    // 1) 拉取：远端更新、且本机没删过的
    for (const [id, at] of Object.entries(remote.scenes)) {
      if (deleted[id] && deleted[id] >= at) continue;
      if (localMap[id] && localMap[id] >= at) continue;
      const raw = await readJson<Scene>(c, `${ROOT}/scenes/${id}.json`);
      if (!raw) continue;
      for (const a of Object.values(raw.assets || {})) {
        if (a.src && a.src.startsWith('assets/')) {
          const cacheKey = 'sync:asset:' + a.src;
          let data = await kv.get<string>(cacheKey);
          if (!data) {
            const bytes = await readFile(c, `${ROOT}/${a.src}`);
            if (!bytes) continue;
            const ext = a.src.split('.').pop() || '';
            const mime = Object.entries(EXT).find(([, e]) => e === ext)?.[0] || 'application/octet-stream';
            data = await blobToDataUrl(new Blob([bytes], { type: mime }));
            await kv.set(cacheKey, data);
          }
          a.src = data;
        }
      }
      const scene = normalizeScene(raw);
      await api.saveScene(scene);
      await kv.set('sync:pushed:' + id, scene.updatedAt);
      // saveScene 会刷新更新时间，按远端时间记录，避免来回同步
      const saved = await api.getScene(id);
      await kv.set('sync:pushed:' + id, saved.updatedAt);
      pulled++;
    }
    // 远端删除的，本机也删除
    for (const [id, at] of Object.entries(remote.deleted || {})) {
      if (localMap[id] && localMap[id] <= at) {
        await api.deleteScene(id).catch(() => undefined);
        pulled++;
      }
    }
    // 项目：按 id 合并，较新的为准
    const lp = await listProjects();
    const merged = new Map<string, Project>();
    [...remote.projects, ...lp].forEach((p) => {
      const cur = merged.get(p.id);
      if (!cur || p.updatedAt > cur.updatedAt) merged.set(p.id, p);
    });
    const projects = [...merged.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    await kv.set('projects', projects);

    // 2) 推送：本机改过、还没推送的
    const files: OutFile[] = [];
    const nowList = await api.listScenes();
    const sceneTimes: Record<string, string> = { ...remote.scenes };
    const pushedAssets = (await kv.get<Record<string, boolean>>('sync:assets-pushed')) || {};
    for (const s of nowList) {
      sceneTimes[s.id] = s.updatedAt > (sceneTimes[s.id] || '') ? s.updatedAt : sceneTimes[s.id];
      const last = await kv.get<string>('sync:pushed:' + s.id);
      if (last === s.updatedAt && remote.scenes[s.id]) continue;
      const full = await api.getScene(s.id);
      const out: Scene = JSON.parse(JSON.stringify(full));
      for (const a of Object.values(out.assets)) {
        if (!a.src || a.src.startsWith('http')) continue;
        const { bytes, mime } = await srcBytes(a.src);
        const rel = `assets/${a.hash || a.id}.${EXT[mime] || (a.kind === 'model' ? 'glb' : 'bin')}`;
        if (!pushedAssets[rel]) {
          files.push({ path: `${ROOT}/${rel}`, base64: bytesToB64(bytes) });
          pushedAssets[rel] = true;
        }
        a.src = rel;
      }
      files.push({ path: `${ROOT}/scenes/${s.id}.json`, base64: utf8ToB64(JSON.stringify(out)) });
      sceneTimes[s.id] = s.updatedAt;
      pushed++;
    }
    for (const id of Object.keys(deleted)) delete sceneTimes[id];
    const manifest: Manifest = { version: 1, updatedAt: new Date().toISOString(), scenes: sceneTimes, projects, deleted };
    const manifestChanged = pushed || JSON.stringify(remote.projects) !== JSON.stringify(projects) || JSON.stringify(remote.deleted || {}) !== JSON.stringify(deleted);
    if (manifestChanged) {
      files.push({ path: `${ROOT}/index.json`, base64: utf8ToB64(JSON.stringify(manifest, null, 1)) });
      await commitFiles(c, files, `同步：${pushed} 个场景`);
      for (const s of nowList) await kv.set('sync:pushed:' + s.id, s.updatedAt);
      await kv.set('sync:assets-pushed', pushedAssets);
    }
    st.set({ state: 'ok', at: new Date().toISOString(), text: pulled || pushed ? `已同步：拉取 ${pulled}，上传 ${pushed}` : '已是最新' });
    if (pulled) window.dispatchEvent(new Event('ar-studio-synced'));
  } catch (e) {
    st.set({ state: 'error', text: e instanceof Error ? e.message : '同步失败' });
    throw e;
  }
}

/** 有改动时，10 秒后自动同步一次 */
let timer = 0;
export function scheduleSync() {
  if (!cfg()) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => syncNow('auto').catch(() => undefined), 10000);
}
export { saveProjects };
