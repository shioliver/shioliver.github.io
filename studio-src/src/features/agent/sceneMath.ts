import type { Scene, Vec3 } from '@/types/scene';
import { LANG_KEYS } from '@/types/scene';

export const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const SPOT_COLORS = ['#1f6bff', '#e0793a', '#12a37f', '#8a62c9', '#d9534f', '#2fa3a0', '#c9822e', '#5a7bd6', '#e46a9a', '#3f8fbf'];
export function targetAspect(scene: Scene) {
  const a = scene.assets[scene.target.asset];
  return a && a.w ? a.h / a.w : 1;
}
/** 识别图上的位置（0~1，左上为原点）→ 场景坐标 */
export function uvToPos(scene: Scene, u: number, v: number, z = 0.1): Vec3 {
  const ar = targetAspect(scene);
  return [r3(u - 0.5), r3((0.5 - v) * ar), z];
}
/** 给模型看的场景摘要 */
export function sceneDigest(scene: Scene) {
  const ar = targetAspect(scene);
  return JSON.stringify({
    title: scene.settings.name,
    target: scene.target.asset,
    targetAspect: Math.round(ar * 100) / 100,
    assets: Object.values(scene.assets).map((a) => ({ id: a.id, name: a.name, kind: a.kind || 'image', w: a.w, h: a.h })),
    landing: scene.settings.landing,
    bgm: scene.settings.bgm || undefined,
    photo: scene.settings.photo,
    share: scene.settings.share,
    activity: { start: scene.settings.access.start || undefined, end: scene.settings.access.end || undefined, hasPassword: !!scene.settings.access.pwHash },
    intro: scene.narration.intro,
    spots: scene.narration.spots.map((s) => ({ id: s.id, name: s.name.zh, text_zh: (s.text.zh || '').slice(0, 80), langs: LANG_KEYS.filter((k) => (s.text[k] || '').trim()) })),
    objects: scene.objects.map((o) => ({
      id: o.id, name: o.name, note: o.note || undefined, type: o.type, locked: o.locked || undefined, hidden: o.hidden || undefined, group: o.group || undefined,
      media: o.type === 'video' || o.type === 'model' ? { alphaPack: o.media.alphaPack, tint: o.media.tint || undefined, clip: o.media.clip, shadow: o.media.shadow, gesture: o.media.gesture } : o.media.gesture ? { gesture: true } : undefined,
      widget: ['quiz', 'form', 'countdown'].includes(o.click.action) ? o.click.widget : undefined, goto: o.click.goto || undefined, effect: o.type === 'effect' ? o.fx.preset : undefined, asset: o.asset || undefined, label: o.text.zh || undefined,
      u: r3(o.position[0] + 0.5), v: r3(0.5 - o.position[1] / ar), height: o.position[2], scale: o.scale[0], rotation: o.rotation,
      visible: o.visible, enter: o.anim.enter, loop: o.anim.loop, delay: o.anim.delay, click: o.click.action, card: o.click.card || undefined, spot: o.click.spot || undefined, sound: o.click.sound || undefined,
      events: o.events.length ? o.events.map((e) => ({ on: e.on, after: e.after || undefined, when: e.when || undefined, action: e.do.action, targets: e.do.targets.length ? e.do.targets : undefined, spot: e.do.spot || undefined })) : undefined,
      keyframes: o.keyframes.length ? o.keyframes.map((k) => ({ t: k.t, u: r3(k.position[0] + 0.5), v: r3(0.5 - k.position[1] / ar), height: k.position[2], scale: k.scale[0] })) : undefined,
    })),
  });
}
