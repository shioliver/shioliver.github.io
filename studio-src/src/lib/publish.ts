/* =====================================================================
   静态发布：作品写进 GitHub 仓库的 works/<作品编号>/ 文件夹，GitHub Pages 托管。
   works/<slug>/scene.json      场景（素材地址是相对路径）
   works/<slug>/a/<素材>.<扩展名> 素材文件
   works/<slug>/targets.mind    识别数据
   works/c-<slug>/collection.json + targets.mind   合集（一个链接识别多张海报）
   一次发布只产生一个提交（Git Data API）。
   ===================================================================== */
import type { Asset, Scene } from '@/types/scene';
import { normalizeScene } from '@/features/scene/normalize';
import { env } from '@/config/env';
import { kv } from './kv';
import type { PublishConfig } from '@/stores/publish';

/** 本站的作品目录（与 studio 同一个 GitHub Pages 站点） */
export function worksBase(dir = 'works') {
  const base = new URL(env.baseUrl, window.location.origin);
  return new URL(`../${dir}/`, base).href;
}

type Json = Record<string, unknown>;
export async function gh<T = Json>(c: PublishConfig, method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}${path}`, {
      method,
      headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('连不上 GitHub，请检查网络');
  }
  const text = await res.text();
  if (!res.ok) {
    let m = text.slice(0, 200);
    try {
      m = String((JSON.parse(text) as Json).message || m);
    } catch {
      /* 非 JSON */
    }
    if (res.status === 401) throw new Error('GitHub 令牌无效或已过期');
    if (res.status === 403) throw new Error('GitHub 令牌没有写入这个仓库的权限：' + m);
    if (res.status === 404) throw new Error('找不到仓库或分支，请检查发布设置（令牌也可能没有访问这个仓库的权限）');
    throw new Error(`GitHub 返回 ${res.status}：${m}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export interface OutFile { path: string; base64: string }

export interface GalleryItem {
  slug: string;
  name: string;
  subtitle: string;
  /** 相对作品目录的封面路径 */
  cover: string;
  track: 'image' | 'face';
  langs: string[];
  objects: number;
  publishedAt: string | null;
}

function b64ToUtf8(b64: string) {
  const bin = atob(b64.replace(/\s/g, ''));
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(arr);
}
/** 读仓库里的 JSON 文件（不存在返回 null） */
async function readRepoJson<T>(c: PublishConfig, path: string): Promise<T | null> {
  try {
    const r = await gh<{ content?: string }>(c, 'GET', `/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(c.branch)}`);
    return r.content ? (JSON.parse(b64ToUtf8(r.content)) as T) : null;
  } catch {
    return null;
  }
}

/** 作品广场：读取网站上的作品清单 */
export async function fetchGallery(dir = 'works'): Promise<(GalleryItem & { coverUrl: string })[]> {
  const base = worksBase(dir);
  const r = await fetch(`${base}index.json?v=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok || (r.headers.get('content-type') || '').includes('text/html')) return [];
  const list = (await r.json()) as GalleryItem[];
  return (Array.isArray(list) ? list : []).map((x) => ({ ...x, coverUrl: x.cover ? new URL(x.cover, base).href : '' }));
}

/** 把多个文件一次性提交到仓库 */
export async function commitFiles(c: PublishConfig, files: OutFile[], message: string, onProgress?: (done: number, total: number) => void) {
  const ref = await gh<{ object: { sha: string } }>(c, 'GET', `/git/ref/heads/${encodeURIComponent(c.branch)}`);
  const head = ref.object.sha;
  const commit = await gh<{ tree: { sha: string } }>(c, 'GET', `/git/commits/${head}`);
  const tree: { path: string; mode: string; type: string; sha: string }[] = [];
  let done = 0;
  for (const f of files) {
    const b = await gh<{ sha: string }>(c, 'POST', '/git/blobs', { content: f.base64, encoding: 'base64' });
    tree.push({ path: f.path, mode: '100644', type: 'blob', sha: b.sha });
    onProgress?.(++done, files.length);
  }
  const t = await gh<{ sha: string }>(c, 'POST', '/git/trees', { base_tree: commit.tree.sha, tree });
  const nc = await gh<{ sha: string }>(c, 'POST', '/git/commits', { message, tree: t.sha, parents: [head] });
  await gh(c, 'PATCH', `/git/refs/heads/${encodeURIComponent(c.branch)}`, { sha: nc.sha });
  return nc.sha;
}

export async function checkRepo(c: PublishConfig) {
  const r = await gh<{ full_name: string; permissions?: { push?: boolean } }>(c, 'GET', '');
  if (r.permissions && r.permissions.push === false) throw new Error('令牌可以读这个仓库，但没有写入权限');
  return r.full_name;
}

const EXT: Record<string, string> = {
  'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/aac': 'aac', 'model/gltf-binary': 'glb', 'model/gltf+json': 'gltf',
};
function utf8ToB64(s: string) {
  const bytes = new TextEncoder().encode(s);
  return bytesToB64(bytes);
}
export function bytesToB64(bytes: Uint8Array) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function srcToB64(src: string): Promise<{ b64: string; mime: string }> {
  const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(src);
  if (m) {
    const mime = m[1] || 'application/octet-stream';
    return { b64: m[2] ? m[3] : utf8ToB64(decodeURIComponent(m[3])), mime };
  }
  const r = await fetch(src);
  if (!r.ok) throw new Error('素材读取失败：' + src.slice(0, 60));
  const blob = await r.blob();
  return { b64: bytesToB64(new Uint8Array(await blob.arrayBuffer())), mime: blob.type };
}
function extOf(a: Asset, mime: string) {
  mime = (mime || '').split(';')[0].trim();
  if (EXT[mime]) return EXT[mime];
  if (a.kind === 'model') return 'glb';
  if (a.kind === 'video') return 'mp4';
  if (a.kind === 'audio') return 'mp3';
  if (a.kind === 'gif') return 'gif';
  return 'png';
}

/** 发布一个作品，返回作品文件夹地址 */
export async function publishWorkToGitHub(c: PublishConfig, scene: Scene, log: (m: string) => void, onProgress?: (done: number, total: number) => void) {
  const folder = `${c.dir}/${scene.slug}`;
  const prevKey = `gh:assets:${c.owner}/${c.repo}/${scene.slug}`;
  const prev = (await kv.get<Record<string, string>>(prevKey)) || {};
  const files: OutFile[] = [];
  const out: Scene = JSON.parse(JSON.stringify(scene));
  const record: Record<string, string> = {};
  for (const a of Object.values(scene.assets)) {
    const used = scene.target.asset === a.id || scene.settings.bgm === a.id || scene.settings.landing.bg === a.id || scene.objects.some((o) => o.asset === a.id || o.click.card === a.id || o.click.sound === a.id);
    if (!used) {
      delete out.assets[a.id];
      continue;
    }
    const prevFile = prev[a.id];
    if (prevFile && prevFile.split('|')[0] === a.hash) {
      out.assets[a.id].src = prevFile.split('|')[1];
      record[a.id] = prevFile;
      continue;
    }
    const { b64, mime } = await srcToB64(a.src);
    const rel = `a/${a.id}.${extOf(a, mime)}`;
    files.push({ path: `${folder}/${rel}`, base64: b64 });
    out.assets[a.id].src = rel;
    record[a.id] = `${a.hash}|${rel}`;
  }
  if (scene.target.mindUrl) {
    const { b64 } = await srcToB64(scene.target.mindUrl);
    files.push({ path: `${folder}/targets.mind`, base64: b64 });
    out.target.mindUrl = 'targets.mind';
  }
  out.status = 'published';
  out.publishedAt = new Date().toISOString();
  files.push({ path: `${folder}/scene.json`, base64: utf8ToB64(JSON.stringify(out)) });
  files.push({ path: `${folder}/index.html`, base64: utf8ToB64(sharePage(scene, out, folder)) });
  log('更新作品广场…');
  const list = (await readRepoJson<GalleryItem[]>(c, `${c.dir}/index.json`)) || [];
  const rest = list.filter((x) => x.slug !== scene.slug);
  if (scene.settings.listed) {
    const coverId = [scene.settings.landing.bg, ...scene.objects.filter((o) => o.type === 'image').map((o) => o.asset), scene.target.asset].find((id) => id && out.assets[id] && id !== 'face_guide') || scene.target.asset;
    const cover = out.assets[coverId] ? `${scene.slug}/${out.assets[coverId].src}` : '';
    rest.unshift({
      slug: scene.slug, name: scene.settings.name, subtitle: scene.settings.landing.subtitle || '', cover, track: scene.settings.track,
      langs: ['zh', 'en', 'fr', 'pt', 'ar'].filter((k) => scene.narration.spots.some((p) => (p.text as Record<string, string | undefined>)[k])),
      objects: scene.objects.length, publishedAt: out.publishedAt,
    });
  }
  files.push({ path: `${c.dir}/index.json`, base64: utf8ToB64(JSON.stringify(rest.slice(0, 500))) });
  log(`上传 ${files.length} 个文件到 GitHub…`);
  await commitFiles(c, files, `发布作品：${scene.settings.name}（${scene.slug}）`, onProgress);
  await kv.set(prevKey, record);
  await kv.set(`gh:pub:${scene.slug}`, out.publishedAt);
  return folder;
}

/** 读取已发布的作品（GitHub Pages 上的 scene.json），素材路径转成完整地址 */
export async function fetchPublishedScene(slug: string, dir = 'works'): Promise<Scene | null> {
  const url = new URL(`${encodeURIComponent(slug)}/scene.json`, worksBase(dir));
  let r: Response;
  try {
    r = await fetch(url.href + `?v=${Date.now()}`, { cache: 'no-store' });
  } catch {
    return null;
  }
  if (!r.ok) return null;
  const ct = r.headers.get('content-type') || '';
  if (ct.includes('text/html')) return null;
  const raw = (await r.json()) as Scene;
  const s = normalizeScene(raw);
  const abs = (p: string) => (p && !/^(data:|blob:|https?:)/.test(p) ? new URL(p, url).href : p);
  Object.values(s.assets).forEach((a) => {
    a.src = abs(a.src);
  });
  s.target.mindUrl = abs(s.target.mindUrl);
  return s;
}

export interface Collection {
  id: string;
  slug: string;
  name: string;
  items: string[];
  updatedAt: string;
  publishedAt: string | null;
}
export interface PublishedCollection { name: string; scenes: Scene[]; mindUrl: string }

export async function publishCollectionToGitHub(c: PublishConfig, col: Collection, mind: Uint8Array, log: (m: string) => void) {
  const folder = `${c.dir}/c-${col.slug}`;
  const json = { name: col.name, slug: col.slug, items: col.items, mindUrl: 'targets.mind', updatedAt: new Date().toISOString() };
  log('上传合集到 GitHub…');
  await commitFiles(c, [
    { path: `${folder}/targets.mind`, base64: bytesToB64(mind) },
    { path: `${folder}/collection.json`, base64: utf8ToB64(JSON.stringify(json)) },
  ], `发布合集：${col.name}`);
  return folder;
}

export async function fetchPublishedCollection(slug: string, dir = 'works'): Promise<PublishedCollection> {
  const url = new URL(`c-${encodeURIComponent(slug)}/collection.json`, worksBase(dir));
  const r = await fetch(url.href + `?v=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok || (r.headers.get('content-type') || '').includes('text/html')) throw new Error('这个合集还没有发布，或者刚发布还没生效（大约 1 分钟）');
  const j = (await r.json()) as { name?: string; items?: string[]; mindUrl?: string };
  const scenes: Scene[] = [];
  for (const s of j.items || []) {
    const sc = await fetchPublishedScene(s, dir);
    if (!sc) throw new Error(`合集里的作品「${s}」读取失败`);
    scenes.push(sc);
  }
  if (!scenes.length) throw new Error('合集是空的');
  return { name: j.name || '合集', scenes, mindUrl: j.mindUrl ? new URL(j.mindUrl, url).href : '' };
}

/* 合集列表保存在本机 */
const COL_KEY = 'collections';
export const listCollections = async () => (await kv.get<Collection[]>(COL_KEY)) || [];
export async function saveCollection(col: Collection) {
  const list = await listCollections();
  await kv.set(COL_KEY, [col, ...list.filter((x) => x.id !== col.id)]);
}
export async function deleteCollection(id: string) {
  await kv.set(COL_KEY, (await listCollections()).filter((x) => x.id !== id));
}
export const githubPublishedAt = (slug: string) => kv.get<string>(`gh:pub:${slug}`);

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
/** 分享页：带标题、描述、封面的 meta 标签，打开后跳到手机导览页 */
function sharePage(scene: Scene, out: Scene, folder: string) {
  const sh = scene.settings.share;
  const title = sh.title || scene.settings.name;
  const desc = sh.desc || scene.settings.landing.subtitle || '扫码体验 AR';
  const coverId = sh.cover && out.assets[sh.cover] ? sh.cover : out.target.asset;
  const base = new URL(`../${folder}/`, new URL(env.baseUrl, window.location.origin)).href;
  const cover = out.assets[coverId] ? new URL(out.assets[coverId].src, base).href : '';
  const guide = new URL(env.baseUrl, window.location.origin).href + (env.routerMode === 'hash' ? `#/guide/${scene.slug}` : `guide/${scene.slug}`);
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
${cover ? `<meta property="og:image" content="${esc(cover)}"><meta itemprop="image" content="${esc(cover)}"><link rel="apple-touch-icon" href="${esc(cover)}">` : ''}
<meta itemprop="name" content="${esc(title)}"><meta itemprop="description" content="${esc(desc)}">
<meta http-equiv="refresh" content="0;url=${esc(guide)}"><script>location.replace(${JSON.stringify(guide)})</script>
</head><body style="font-family:sans-serif;text-align:center;padding:40px">${cover ? `<img src="${esc(cover)}" alt="" style="max-width:240px;border-radius:16px">` : ''}<h2>${esc(title)}</h2><p>${esc(desc)}</p><p><a href="${esc(guide)}">打开 AR 体验</a></p></body></html>`;
}
