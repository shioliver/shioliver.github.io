import type { Asset, Scene, SceneObject, Spot, Vec3 } from '@/types/scene';

export const newId = (p = 'obj') => `${p}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-2)}`;
const num = (v: unknown, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const vec = (v: unknown, d: Vec3): Vec3 => {
  const a = Array.isArray(v) ? v : [];
  return [num(a[0], d[0]), num(a[1], d[1]), num(a[2], d[2])];
};
type Loose = Record<string, unknown>;

export function normalizeObject(raw: Partial<SceneObject> | Loose = {}): SceneObject {
  const o = raw as Loose;
  const anim = (o.anim ?? {}) as Loose;
  const click = (o.click ?? {}) as Loose;
  return {
    id: String(o.id || newId()),
    name: String(o.name || '物体'),
    type: o.type === 'label' ? 'label' : 'image',
    asset: String(o.asset || ''),
    text: { ...((o.text as object) || {}) },
    icon: String(o.icon || ''),
    color: String(o.color || ''),
    position: vec(o.position, [0, 0, 0.1]),
    rotation: vec(o.rotation, [0, 0, 0]),
    scale: vec(o.scale, [0.3, 0.3, 0.3]),
    opacity: num(o.opacity, 1),
    visible: o.visible !== false,
    billboard: !!o.billboard,
    list: o.list !== false,
    anim: {
      enter: (anim.enter as SceneObject['anim']['enter']) || 'pop',
      delay: num(anim.delay, 0),
      duration: num(anim.duration, 0.6),
      loop: (anim.loop as SceneObject['anim']['loop']) || 'none',
      speed: num(anim.speed, 1),
      amp: num(anim.amp, 1),
    },
    click: {
      action: (click.action as SceneObject['click']['action']) || 'none',
      card: String(click.card || ''),
      spot: String(click.spot || ''),
      targets: Array.isArray(click.targets) ? click.targets.map(String) : [],
      url: String(click.url || ''),
    },
  };
}

export function normalizeScene(raw: unknown): Scene {
  const s = (raw || {}) as Loose;
  const settings = (s.settings || {}) as Loose;
  const target = (s.target || {}) as Loose;
  const narration = (s.narration || {}) as Loose;
  const assets: Record<string, Asset> = {};
  Object.entries((s.assets || {}) as Record<string, Loose>).forEach(([id, a]) => {
    assets[id] = { id, name: String(a.name || id), src: String(a.src || ''), w: num(a.w, 1), h: num(a.h, 1), hash: String(a.hash || id), size: a.size ? num(a.size) : undefined };
  });
  const spots: Spot[] = ((narration.spots as Loose[]) || []).map((p) => ({
    id: String(p.id), icon: String(p.icon || '📍'), color: String(p.color || '#1f6bff'),
    name: { ...((p.name as object) || {}) }, text: { ...((p.text as object) || {}) }, tag: p.tag ? String(p.tag) : undefined,
  }));
  return {
    id: String(s.id || newId('scn')),
    slug: String(s.slug || s.id || 'scene'),
    schemaVersion: 1,
    settings: { name: String(settings.name || '未命名场景'), printWidth: num(settings.printWidth, 0.6) || 0.6 },
    assets,
    target: { asset: String(target.asset || Object.keys(assets)[0] || ''), mindUrl: String(target.mindUrl || ''), mindHash: String(target.mindHash || '') },
    narration: { intro: String(narration.intro || ''), spots },
    objects: ((s.objects as Loose[]) || []).map(normalizeObject),
    status: s.status === 'published' ? 'published' : 'draft',
    updatedAt: String(s.updatedAt || new Date().toISOString()),
    publishedAt: s.publishedAt ? String(s.publishedAt) : null,
    publishedVersion: num(s.publishedVersion, 0),
  };
}
