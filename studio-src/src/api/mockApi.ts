/* 演示数据：不需要后端，作品存在当前浏览器里。设置 VITE_USE_MOCK=false 后不再使用 */
import type { ApiService } from './service';
import type { AnalyticsEvent, SceneStats, SceneSummary } from '@/types/api';
import { LANG_KEYS, type LangKey, type Scene } from '@/types/scene';
import { normalizeScene, newId } from '@/features/scene/normalize';
import { loadTemplateScene } from '@/features/templates/templates';
import { blobToDataUrl, hashString } from '@/lib/image';
import { kv } from '@/lib/kv';
import { ApiError } from './http';

const P = 'mock2:';
const K = {
  index: P + 'scenes',
  draft: (id: string) => `${P}draft:${id}`,
  pub: (slug: string) => `${P}pub:${slug}`,
  events: P + 'events',
};
const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const ids = async () => (await kv.get<string[]>(K.index)) || [];

async function draft(id: string): Promise<Scene> {
  const s = await kv.get<Scene>(K.draft(id));
  if (!s) throw new ApiError(404, '作品不存在或已被删除');
  return normalizeScene(s);
}
function summary(s: Scene): SceneSummary {
  const ta = s.assets[s.target.asset];
  return {
    id: s.id, slug: s.slug, name: s.settings.name, thumbnail: ta?.src || '', status: s.status, updatedAt: s.updatedAt,
    publishedAt: s.publishedAt, publishedVersion: s.publishedVersion, objectCount: s.objects.length,
  };
}

export const mockApi: ApiService = {
  async login(body) {
    await wait(300);
    if (!body.username.trim()) throw new ApiError(400, '请输入账号');
    return { access_token: 'mock-' + Date.now(), token_type: 'bearer', user: { id: 'u_demo', name: body.username.trim(), role: 'admin' } };
  },
  async me() {
    return { id: 'u_demo', name: '创作者', role: 'admin' };
  },
  async listScenes() {
    const list = await Promise.all((await ids()).map((id) => kv.get<Scene>(K.draft(id))));
    return list
      .filter((x): x is Scene => !!x)
      .map((s) => summary(normalizeScene(s)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  async createScene(body) {
    await wait();
    const id = newId('scn');
    const base = body.scene ? normalizeScene(JSON.parse(JSON.stringify(body.scene))) : normalizeScene({});
    const s: Scene = {
      ...base, id, slug: body.slug || id.replace(/^scn_/, 'w-'), settings: { ...base.settings, name: body.name || base.settings.name },
      status: 'draft', publishedAt: null, publishedVersion: 0, updatedAt: new Date().toISOString(),
    };
    await kv.set(K.draft(id), s);
    await kv.set(K.index, [id, ...(await ids()).filter((x) => x !== id)]);
    return s;
  },
  getScene: async (id) => {
    await wait(60);
    return draft(id);
  },
  async saveScene(scene) {
    const saved = { ...scene, updatedAt: new Date().toISOString() };
    await kv.set(K.draft(scene.id), saved);
    const list = await ids();
    if (!list.includes(scene.id)) await kv.set(K.index, [scene.id, ...list]);
    return saved;
  },
  async deleteScene(id) {
    const s = await kv.get<Scene>(K.draft(id));
    await kv.set(K.index, (await ids()).filter((x) => x !== id));
    await kv.del(K.draft(id));
    if (s) await kv.del(K.pub(s.slug));
  },
  async publishScene(id) {
    await wait(300);
    const s = await draft(id);
    const version = (s.publishedVersion || 0) + 1;
    const publishedAt = new Date().toISOString();
    const pub = { ...s, status: 'published' as const, publishedVersion: version, publishedAt };
    await kv.set(K.pub(s.slug), pub);
    await kv.set(K.draft(id), pub);
    return { id, slug: s.slug, version, publishedAt };
  },
  async getPublishedScene(slug) {
    const s = await kv.get<Scene>(K.pub(slug));
    if (s) return normalizeScene(s);
    if (slug === 'chuancun') {
      const t = await loadTemplateScene('chuancun');
      return { ...t, slug: 'chuancun', status: 'published' };
    }
    throw new ApiError(404, '这个作品还没有发布（演示模式下只能在发布它的浏览器里看到）');
  },
  async uploadAsset(_sceneId, file, meta) {
    const src = await blobToDataUrl(file);
    return { id: newId('img'), name: meta.name, src, w: meta.w, h: meta.h, hash: hashString(src), size: file.size };
  },
  async deleteAsset() {
    /* 演示模式无需处理 */
  },
  async uploadTargetMind(_sceneId, data, hash) {
    const mindUrl = await blobToDataUrl(new Blob([data], { type: 'application/octet-stream' }));
    return { mindUrl, mindHash: hash };
  },
  async getStats(sceneId, range): Promise<SceneStats> {
    const days = range === '30d' ? 30 : 7;
    const events = ((await kv.get<AnalyticsEvent[]>(K.events)) || []).filter((e) => e.sceneId === sceneId);
    const count = (t: AnalyticsEvent['type']) => events.filter((e) => e.type === t).length;
    const daily = Array.from({ length: days }, (_, i) => ({ date: new Date(Date.now() - (days - 1 - i) * 864e5).toISOString().slice(0, 10), scans: 0, plays: 0 }));
    daily[days - 1].scans = count('scan_success');
    daily[days - 1].plays = count('narration_play');
    const byLang = Object.fromEntries(LANG_KEYS.map((k) => [k, events.filter((e) => e.lang === k).length])) as Record<LangKey, number>;
    return { range, scans: count('scan_success'), scanSuccessRate: 1, visitors: count('open'), plays: count('narration_play'), avgDwellSec: 0, daily, byLang, topSpots: [] };
  },
  async track(evt) {
    const list = (await kv.get<AnalyticsEvent[]>(K.events)) || [];
    list.push(evt);
    await kv.set(K.events, list.slice(-2000));
  },
};

export async function resetMockData() {
  await kv.clear(P);
}
