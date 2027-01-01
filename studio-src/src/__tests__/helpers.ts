import { normalizeScene } from '@/features/scene/normalize';
import type { Scene } from '@/types/scene';

/** 测试用场景：物体都是无素材的图片（不需要加载贴图） */
export function makeScene(objects: Record<string, unknown>[] = [], extra: Record<string, unknown> = {}): Scene {
  return normalizeScene({
    id: 'scn_test', slug: 'test', settings: { name: '测试场景' },
    narration: { intro: 'intro', spots: [{ id: 'intro', name: { zh: '开场' }, text: { zh: '你好', en: 'Hello' } }, { id: 'sp1', name: { zh: '地点一' }, text: { zh: '讲解一' } }] },
    objects: objects.map((o) => ({ type: 'image', asset: '', ...o })),
    ...extra,
  });
}
