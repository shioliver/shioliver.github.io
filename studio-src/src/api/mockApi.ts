/* 演示数据：不需要后端，数据存在当前浏览器里。设置 VITE_USE_MOCK=false 后不再使用 */
import type { ApiService } from './service';
import type { AnalyticsEvent, SceneStats, SceneSummary } from '@/types/api';
import { LANG_KEYS, type LangKey, type Scene } from '@/types/scene';
import { normalizeScene, newId } from '@/features/scene/normalize';
import { blobToDataUrl, hashString } from '@/lib/image';
import { kv } from '@/lib/kv';
import { assetBase } from '@/config/env';
import { ApiError } from './http';

const K = {
  index: 'mock:scenes',
  draft: (id: string) => `mock:draft:${id}`,
  pub: (slug: string) => `mock:pub:${slug}`,
  events: 'mock:events',
};
const wait = (ms = 160) => new Promise((r) => setTimeout(r, ms));
let seeding: Promise<string[]> | null = null;

async function seed(): Promise<string[]> {
  const ids = await kv.get<string[]>(K.index);
  if (ids && ids.length) return ids;
  if (!seeding) {
    seeding = (async () => {
      const r = await fetch(assetBase('demo/scene.seed.json'));
      if (!r.ok) throw new ApiError(r.status, '演示数据加载失败');
      const s = normalizeScene(await r.json());
      await kv.set(K.draft(s.id), s);
      await kv.set(K.pub(s.slug), { ...s, status: 'published' });
      await kv.set(K.index, [s.id]);
      return [s.id];
    })();
  }
  return seeding;
}
async function draft(id: string): Promise<Scene> {
  await seed();
  const s = await kv.get<Scene>(K.draft(id));
  if (!s) throw new ApiError(404, '场景不存在');
  return normalizeScene(s);
}
function summary(s: Scene): SceneSummary {
  const ta = s.assets[s.target.asset];
  return {
    id: s.id, slug: s.slug, name: s.settings.name, thumbnail: ta?.src || '', status: s.status, updatedAt: s.updatedAt,
    publishedAt: s.publishedAt, publishedVersion: s.publishedVersion, objectCount: s.objects.length,
  };
}
function rand(seedStr: string) {
  let h = 0;
  for (const c of seedStr) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return () => {
    h = (h * 1664525 + 1013904223) >>> 0;
    return h / 4294967296;
  };
}

export const mockApi: ApiService = {
  async login(body) {
    await wait(300);
    if (!body.username.trim()) throw new ApiError(400, '请输入账号');
    return { access_token: 'mock-' + Date.now(), token_type: 'bearer', user: { id: 'u_demo', name: body.username.trim(), role: 'admin' } };
  },
  async me() {
    return { id: 'u_demo', name: '演示管理员', role: 'admin' };
  },
  async listScenes() {
    const ids = await seed();
    const list = await Promise.all(ids.map((id) => kv.get<Scene>(K.draft(id))));
    return list.filter((x): x is Scene => !!x).map((s) => summary(normalizeScene(s)));
  },
  async createScene(body) {
    const ids = await seed();
    const tpl = await draft(ids[0]);
    const id = newId('scn');
    const s: Scene = {
      ...tpl, id, slug: body.slug || id, settings: { ...tpl.settings, name: body.name }, objects: [], narration: { intro: '', spots: [] },
      status: 'draft', publishedAt: null, publishedVersion: 0, updatedAt: new Date().toISOString(),
      assets: { [tpl.target.asset]: tpl.assets[tpl.target.asset] },
    };
    await kv.set(K.draft(id), s);
    await kv.set(K.index, [...ids, id]);
    return s;
  },
  getScene: async (id) => {
    await wait();
    return draft(id);
  },
  async saveScene(scene) {
    await wait(120);
    const saved = { ...scene, updatedAt: new Date().toISOString() };
    await kv.set(K.draft(scene.id), saved);
    return saved;
  },
  async publishScene(id) {
    await wait(400);
    const s = await draft(id);
    const version = (s.publishedVersion || 0) + 1;
    const publishedAt = new Date().toISOString();
    const pub = { ...s, status: 'published' as const, publishedVersion: version, publishedAt };
    await kv.set(K.pub(s.slug), pub);
    await kv.set(K.draft(id), pub);
    return { id, slug: s.slug, version, publishedAt };
  },
  async getPublishedScene(slug) {
    await seed();
    const s = await kv.get<Scene>(K.pub(slug));
    if (!s) throw new ApiError(404, '这个导览还没有发布');
    return normalizeScene(s);
  },
  async uploadAsset(_sceneId, file, meta) {
    await wait(200);
    const src = await blobToDataUrl(file);
    return { id: newId('img'), name: meta.name, src, w: meta.w, h: meta.h, hash: hashString(src), size: file.size };
  },
  async deleteAsset() {
    await wait(80);
  },
  async uploadTargetMind(_sceneId, data, hash) {
    const mindUrl = await blobToDataUrl(new Blob([data], { type: 'application/octet-stream' }));
    return { mindUrl, mindHash: hash };
  },
  async getStats(sceneId, range): Promise<SceneStats> {
    await wait(220);
    const s = await draft(sceneId).catch(() => null);
    const days = range === '30d' ? 30 : 7;
    const rnd = rand(sceneId + range);
    const events = (await kv.get<AnalyticsEvent[]>(K.events)) || [];
    const mine = events.filter((e) => e.sceneId === sceneId);
    const daily = Array.from({ length: days }, (_, i) => {
      const d = new Date(Date.now() - (days - 1 - i) * 864e5);
      const scans = Math.round(60 + rnd() * 90 + Math.sin(i / 1.3) * 25);
      return { date: d.toISOString().slice(0, 10), scans, plays: Math.round(scans * (1.6 + rnd())) };
    });
    const local = (t: AnalyticsEvent['type']) => mine.filter((e) => e.type === t).length;
    daily[days - 1].scans += local('scan_success');
    daily[days - 1].plays += local('narration_play');
    const scans = daily.reduce((a, b) => a + b.scans, 0);
    const plays = daily.reduce((a, b) => a + b.plays, 0);
    const weights: Record<LangKey, number> = { zh: 46, en: 22, fr: 11, pt: 9, ar: 12 };
    const byLang = Object.fromEntries(LANG_KEYS.map((k) => [k, Math.round(scans * weights[k] / 100 * (0.85 + rnd() * 0.3))])) as Record<LangKey, number>;
    const spots = s ? s.narration.spots : [];
    const topSpots = spots.map((p) => ({ spotId: p.id, plays: Math.round(plays / Math.max(1, spots.length) * (0.4 + rnd() * 1.2)) })).sort((a, b) => b.plays - a.plays);
    return { range, scans, scanSuccessRate: 0.9 + rnd() * 0.08, visitors: Math.round(scans * 0.78), plays, avgDwellSec: Math.round(140 + rnd() * 80), daily, byLang, topSpots };
  },
  async track(evt) {
    const list = (await kv.get<AnalyticsEvent[]>(K.events)) || [];
    list.push(evt);
    await kv.set(K.events, list.slice(-2000));
  },
};

export async function resetMockData() {
  await kv.clear('mock:');
  seeding = null;
}
