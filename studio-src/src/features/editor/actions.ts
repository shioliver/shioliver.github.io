import { useEditorStore } from '@/stores/editor';
import { newId } from '@/features/scene/normalize';
import { findSpot } from '@/features/scene/runtime';
import type { EffectPreset, ObjectClick } from '@/types/scene';
import { EFFECT_LABELS } from '@/features/scene/constants';

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const noClick: ObjectClick = { action: 'none', card: '', spot: '', targets: [], url: '', sound: '', widget: { title: '', options: [], answer: -1, seconds: 10, fields: [], done: '' }, goto: '' };

/** 添加图片物体：默认竖立在海报上，出场为“平放展开立起” */
export function addImageObject(assetId: string, at: [number, number] = [0, 0]) {
  const st = useEditorStore.getState();
  const a = st.scene?.assets[assetId];
  if (!a) return;
  const asp = a.w ? a.h / a.w : 1, s = 0.3;
  st.addObject({
    id: newId('img'), name: a.name, type: 'image', asset: assetId,
    position: [at[0], at[1], r3((s * asp) / 2)], rotation: [90, 0, 0], scale: [s, s, s],
    anim: { enter: 'unfold', delay: 0.3, duration: 0.8, loop: 'none', speed: 1, amp: 1 }, click: noClick, list: false,
  });
}

/** 添加文字标签：始终朝向镜头，可绑定一段讲解 */
export function addLabelObject(spotId: string, at: [number, number] = [0, 0]) {
  const st = useEditorStore.getState();
  if (!st.scene) return;
  const sp = findSpot(st.scene, spotId);
  st.addObject({
    id: newId('lb'), name: (sp ? sp.name.zh || sp.id : '文字') + ' 标签', type: 'label', text: sp ? {} : { zh: '新标签' }, billboard: true,
    position: [at[0], at[1], 0.1], rotation: [0, 0, 0], scale: [0.2, 0.2, 0.2],
    anim: { enter: 'pop', delay: 0.6, duration: 0.55, loop: 'bob', speed: 1, amp: 1 },
    click: { ...noClick, action: sp ? 'narrate' : 'none', spot: spotId || '' }, list: !!sp,
  });
}

export const DND_ASSET = 'application/x-ar-asset';
export const DND_SPOT = 'application/x-ar-spot';
export const DND_LAYER = 'application/x-ar-layer';

/** 按素材类型放进场景：图片 / GIF / 视频立在海报上，3D 模型放在海报表面，音频设为背景音乐 */
export function addAssetObject(assetId: string, at: [number, number] = [0, 0]): string {
  const st = useEditorStore.getState();
  const a = st.scene?.assets[assetId];
  if (!a) return '';
  const kind = a.kind || 'image';
  if (kind === 'image') {
    addImageObject(assetId, at);
    return '';
  }
  if (kind === 'audio') {
    st.patchSettings({ bgm: assetId });
    return `已把「${a.name}」设为背景音乐，也可以在物体的「交互」里设为点击音效`;
  }
  const s = kind === 'model' ? 0.35 : 0.4;
  const asp = a.w ? a.h / a.w : 1;
  st.addObject({
    id: newId(kind === 'model' ? 'mdl' : kind === 'video' ? 'vid' : 'gif'), name: a.name, type: kind, asset: assetId,
    position: [at[0], at[1], kind === 'model' ? 0 : r3((s * asp) / 2)], rotation: [90, 0, 0], scale: [s, s, s],
    anim: { enter: kind === 'model' ? 'pop' : 'unfold', delay: 0.4, duration: 0.8, loop: 'none', speed: 1, amp: 1 }, click: noClick, list: false,
  });
  return '';
}

/** 添加特效：默认铺满海报上方 */
export function addEffectObject(preset: EffectPreset, color?: string) {
  const st = useEditorStore.getState();
  if (!st.scene) return;
  const face = st.scene.settings.track === 'face';
  const DEF_COLOR: Record<EffectPreset, string> = { snow: '#ffffff', petals: '#ffb3c7', sparkle: '#ffd54a', confetti: '#ffffff', fireworks: '#ff7a45', ring: '#4f8bff', beam: '#7cc4ff' };
  st.addObject({
    id: newId('fx'), name: EFFECT_LABELS[preset], type: 'effect', asset: '',
    position: [0, face ? 0.2 : 0, face ? 0.2 : 0], rotation: face ? [-90, 0, 0] : [0, 0, 0], scale: preset === 'ring' || preset === 'beam' ? [0.5, 0.5, 0.5] : [1, 1, 1],
    fx: { preset, color: color || DEF_COLOR[preset], count: preset === 'fireworks' ? 160 : 120, size: 1, speed: 1 },
    anim: { enter: 'fade', delay: 0.2, duration: 0.8, loop: 'none', speed: 1, amp: 1 }, click: noClick, list: false,
  });
}
