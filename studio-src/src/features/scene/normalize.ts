import { LANG_KEYS, type LangKey } from '@/types/scene';
import type { WidgetDef } from '@/types/scene';
import type { Asset, AssetKind, EventTrigger, Keyframe, Landing, ObjectClick, Scene, SceneEvent, SceneObject, Spot, Vec3 } from '@/types/scene';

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

export function normalizeClick(raw: unknown): ObjectClick {
  const c = (raw || {}) as Loose;
  return {
    action: (c.action as ObjectClick['action']) || 'none',
    card: String(c.card || ''),
    spot: String(c.spot || ''),
    targets: Array.isArray(c.targets) ? c.targets.map(String) : [],
    url: String(c.url || ''),
    sound: String(c.sound || ''),
    widget: normalizeWidget(c.widget),
    goto: String(c.goto || ''),
  };
}
export function normalizeWidget(raw: unknown): WidgetDef {
  const w = (raw || {}) as Loose;
  return {
    title: String(w.title || ''),
    options: Array.isArray(w.options) ? w.options.map(String).slice(0, 6) : [],
    answer: Number.isInteger(w.answer) ? (w.answer as number) : -1,
    seconds: Math.max(1, Math.min(3600, num(w.seconds, 10))),
    fields: Array.isArray(w.fields) ? w.fields.map(String).slice(0, 6) : [],
    done: String(w.done || ''),
  };
}
const TRIGGERS: EventTrigger[] = ['found', 'delay', 'click', 'animEnd', 'narrEnd', 'lost'];
export function normalizeEvents(v: unknown): SceneEvent[] {
  if (!Array.isArray(v)) return [];
  return (v as Loose[]).slice(0, 30).map((e) => ({
    id: String(e.id || newId('ev')),
    on: TRIGGERS.includes(e.on as EventTrigger) ? (e.on as EventTrigger) : 'found',
    after: Math.max(0, Math.min(600, num(e.after, 0))),
    when: String(e.when || ''),
    do: normalizeClick(e.do),
  }));
}

export function normalizeObject(raw: Partial<SceneObject> | Loose = {}): SceneObject {
  const o = raw as Loose;
  const anim = (o.anim ?? {}) as Loose;
  const click = (o.click ?? {}) as Loose;
  const media = (o.media ?? {}) as Loose;
  const fx = (o.fx ?? {}) as Loose;
  const TYPES = ['image', 'label', 'model', 'video', 'gif', 'effect'];
  return {
    id: String(o.id || newId()),
    name: String(o.name || '物体'),
    note: String(o.note || ''),
    locked: !!o.locked,
    hidden: !!o.hidden,
    group: String(o.group || ''),
    type: (TYPES.includes(String(o.type)) ? o.type : 'image') as SceneObject['type'],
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
    click: normalizeClick(click),
    events: normalizeEvents(o.events),
    media: {
      loop: media.loop !== false,
      muted: media.muted !== false,
      chroma: typeof media.chroma === 'string' && /^#[0-9a-f]{6}$/i.test(media.chroma) ? media.chroma : '',
      similarity: num(media.similarity, 0.35),
      modelAnim: media.modelAnim !== false,
      alphaPack: media.alphaPack === 'side' || media.alphaPack === 'stack' ? media.alphaPack : 'none',
      tint: typeof media.tint === 'string' && /^#[0-9a-f]{6}$/i.test(media.tint) ? media.tint : '',
      clip: Number.isInteger(media.clip) ? (media.clip as number) : -1,
      shadow: media.shadow !== false,
      gesture: !!media.gesture,
    },
    fx: {
      preset: (FX_PRESETS.includes(String(fx.preset)) ? fx.preset : 'sparkle') as SceneObject['fx']['preset'],
      color: typeof fx.color === 'string' && /^#[0-9a-f]{6}$/i.test(fx.color) ? fx.color : '#ffd54a',
      count: Math.max(10, Math.min(400, Math.round(num(fx.count, 120)))),
      size: Math.max(0.2, Math.min(5, num(fx.size, 1))),
      speed: Math.max(0.1, Math.min(5, num(fx.speed, 1))),
    },
    keyframes: normalizeKeyframes(o.keyframes),
    kfLoop: o.kfLoop !== false,
  };
}

const FX_PRESETS = ['snow', 'petals', 'sparkle', 'confetti', 'fireworks', 'ring', 'beam'];
export function normalizeKeyframes(v: unknown): Keyframe[] {
  if (!Array.isArray(v)) return [];
  return (v as Loose[])
    .map((k) => ({ t: Math.max(0.05, num(k.t, 1)), position: vec(k.position, [0, 0, 0.1]), rotation: vec(k.rotation, [0, 0, 0]), scale: vec(k.scale, [0.3, 0.3, 0.3]) }))
    .sort((a, b) => a.t - b.t);
}

const KINDS: AssetKind[] = ['image', 'model', 'video', 'gif', 'audio'];
export function normalizeLanding(v: unknown, name: string): Landing {
  const l = (v || {}) as Loose;
  return {
    enabled: !!l.enabled,
    title: String(l.title || name || ''),
    subtitle: String(l.subtitle || ''),
    button: String(l.button || ''),
    theme: typeof l.theme === 'string' && /^#[0-9a-f]{6}$/i.test(l.theme) ? l.theme : '#1f6bff',
    bg: String(l.bg || ''),
  };
}

/** 没设置过语言的旧作品：中文 + 英文，再加上讲解里已经写了内容的其他语言 */
export function normalizeLangs(v: unknown, spots: Loose[]): LangKey[] {
  const valid = (x: unknown): x is LangKey => LANG_KEYS.includes(x as LangKey);
  if (Array.isArray(v) && v.filter(valid).length) {
    const list = [...new Set(v.filter(valid))];
    return list.includes('zh') ? ['zh', ...list.filter((k) => k !== 'zh')] : list;
  }
  const used = LANG_KEYS.filter((k) => k !== 'zh' && k !== 'en' && spots.some((p) => String(((p.text as Loose) || {})[k] || '').trim()));
  return ['zh', 'en', ...used];
}
export const sceneLangs = (s: Scene): LangKey[] => (s.settings.langs && s.settings.langs.length ? s.settings.langs : ['zh', 'en']);

export function normalizeScene(raw: unknown): Scene {
  const s = (raw || {}) as Loose;
  const settings = (s.settings || {}) as Loose;
  const target = (s.target || {}) as Loose;
  const narration = (s.narration || {}) as Loose;
  const assets: Record<string, Asset> = {};
  Object.entries((s.assets || {}) as Record<string, Loose>).forEach(([id, a]) => {
    assets[id] = { id, name: String(a.name || id), src: String(a.src || ''), w: num(a.w, 1), h: num(a.h, 1), hash: String(a.hash || id), size: a.size ? num(a.size) : undefined, kind: KINDS.includes(a.kind as AssetKind) ? (a.kind as AssetKind) : 'image' };
  });
  const spots: Spot[] = ((narration.spots as Loose[]) || []).map((p) => ({
    id: String(p.id), icon: String(p.icon || '📍'), color: String(p.color || '#1f6bff'),
    name: { ...((p.name as object) || {}) }, text: { ...((p.text as object) || {}) }, tag: p.tag ? String(p.tag) : undefined,
  }));
  return {
    id: String(s.id || newId('scn')),
    slug: String(s.slug || s.id || 'scene'),
    schemaVersion: 1,
    settings: {
      name: String(settings.name || '未命名场景'),
      printWidth: num(settings.printWidth, 0.6) || 0.6,
      landing: normalizeLanding(settings.landing, String(settings.name || '')),
      bgm: String(settings.bgm || ''),
      photo: settings.photo !== false,
      space: settings.space !== false,
      track: settings.track === 'face' ? 'face' : 'image',
      listed: settings.listed !== false,
      project: String(settings.project || ''),
      share: { title: String(((settings.share || {}) as Loose).title || ''), desc: String(((settings.share || {}) as Loose).desc || ''), cover: String(((settings.share || {}) as Loose).cover || '') },
      access: {
        pwHash: String(((settings.access || {}) as Loose).pwHash || ''),
        start: String(((settings.access || {}) as Loose).start || ''),
        end: String(((settings.access || {}) as Loose).end || ''),
        endText: String(((settings.access || {}) as Loose).endText || ''),
      },
      langs: normalizeLangs(settings.langs, (narration.spots as Loose[]) || []),
    },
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
