import type { Scene } from '@/types/scene';
import { sceneLangs } from './normalize';
import { LANG_NAMES } from './constants';
import { findSpot } from './runtime';

export interface CheckItem { level: 'ok' | 'warn'; text: string }

/** 发布前的场景检查 */
export function checkScene(scene: Scene): CheckItem[] {
  const out: CheckItem[] = [];
  const warn = (text: string) => out.push({ level: 'warn', text });
  const ids = new Set(scene.objects.map((o) => o.id));
  const shownBy = new Set<string>();
  scene.objects.forEach((o) => {
    [o.click, ...o.events.map((e) => e.do)].forEach((c) => {
      if (c.action === 'show' || c.action === 'toggle' || c.action === 'replay') c.targets.forEach((t) => shownBy.add(t));
    });
  });
  scene.objects.forEach((o) => {
    const [x, y, z] = o.position;
    if (Math.abs(x) > 1.2 || Math.abs(y) > 1.2 || z > 1.5 || z < -0.3) warn(`「${o.name}」离海报太远，手机镜头可能拍不到`);
    if (o.type === 'image' && !scene.assets[o.asset]) warn(`「${o.name}」的图片素材不存在`);
    if (!o.visible && !shownBy.has(o.id)) warn(`「${o.name}」初始隐藏，但没有物体会把它显示出来`);
    if (['show', 'hide', 'toggle'].includes(o.click.action) && !o.click.targets.some((t) => ids.has(t))) warn(`「${o.name}」的点击动作没有选择目标物体`);
    if (o.click.action === 'narrate' && !findSpot(scene, o.click.spot)) warn(`「${o.name}」设置了播放讲解，但没有选讲解`);
    if (o.click.action === 'link' && !/^https?:\/\//.test(o.click.url)) warn(`「${o.name}」的链接不是 http(s) 开头`);
    if (o.scale[0] < 0.02) warn(`「${o.name}」太小，手机上可能点不到`);
  });
  scene.narration.spots.forEach((s) => {
    const miss = sceneLangs(scene).filter((k) => !(s.text[k] || '').trim());
    if (miss.length) warn(`讲解「${s.name.zh || s.id}」缺少：${miss.map((k) => LANG_NAMES[k]).join('、')}`);
  });
  if (!scene.objects.some((o) => o.click.action !== 'none')) warn('场景里没有可以点击的物体');
  if (!findSpot(scene, scene.narration.intro)) warn('没有设置开场讲解');
  const ta = scene.assets[scene.target.asset];
  if (scene.settings.track === 'face') out.push({ level: 'ok', text: '人脸作品：游客打开前置相机即可体验，不需要海报' });
  else if (!ta) warn('没有识别图');
  else if (scene.target.mindUrl && scene.target.mindHash === ta.hash) out.push({ level: 'ok', text: '识别数据已生成，手机打开免等待' });
  else warn('识别数据还没生成：发布时会自动生成');
  if (!out.some((x) => x.level === 'warn')) out.push({ level: 'ok', text: '场景检查通过，可以发布' });
  return out;
}
