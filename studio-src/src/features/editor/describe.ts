/* 给每一层生成一句话说明：它在场景里是什么（角色），游客点它会发生什么（效果） */
import type { Scene, SceneObject } from '@/types/scene';
import { findSpot } from '@/features/scene/runtime';
import { ACTION_LABELS } from '@/features/scene/constants';

export interface LayerInfo {
  /** 这一层是什么，例如「识别图底图」「立起的图片」「地标标签」 */
  role: string;
  /** 游客点它之后发生什么；没有交互时为空 */
  effect: string;
  /** 完整的一句话说明 */
  summary: string;
  /** 出现方式，例如「扫到海报就出现」「点击「村史馆」后出现」 */
  appear: string;
  interactive: boolean;
  autoCount: number;
}

const nameOf = (scene: Scene, id: string) => scene.objects.find((o) => o.id === id)?.name || '';

export function clickEffect(scene: Scene, d: SceneObject): string {
  const c = d.click;
  const sp = findSpot(scene, c.spot);
  const talk = sp ? `讲解「${sp.name.zh || sp.id}」` : '';
  switch (c.action) {
    case 'none':
      return talk ? `播放${talk}` : '';
    case 'card': {
      const card = scene.assets[c.card];
      return `弹出图文卡片${card ? `「${card.name}」` : '（截取识别图上这一块）'}${talk ? `，同时播放${talk}` : ''}`;
    }
    case 'narrate':
      return talk ? `播放${talk}` : '播放讲解（还没选讲解）';
    case 'show':
    case 'hide':
    case 'toggle': {
      const ts = c.targets.map((t) => nameOf(scene, t)).filter(Boolean);
      const verb = c.action === 'show' ? '显示' : c.action === 'hide' ? '隐藏' : '显示 / 隐藏';
      return `${verb}${ts.length ? `「${ts.join('」「')}」` : '（还没选目标）'}${talk ? `，同时播放${talk}` : ''}`;
    }
    case 'highlight':
      return `闪烁提醒${c.targets.length ? `「${c.targets.map((t) => nameOf(scene, t)).filter(Boolean).join('」「')}」` : '自己'}`;
    case 'replay':
      return `重新播放${c.targets.length ? `「${c.targets.map((t) => nameOf(scene, t)).filter(Boolean).join('」「')}」` : '自己'}的出场动画`;
    case 'stop':
      return '停止讲解';
    case 'quiz':
      return `弹出问答${c.widget.title ? `「${c.widget.title}」` : ''}`;
    case 'form':
      return `弹出留资表单${c.widget.title ? `「${c.widget.title}」` : ''}`;
    case 'countdown':
      return `开始 ${c.widget.seconds} 秒倒计时`;
    case 'goto': {
      return c.goto ? `跳转到场景 ${c.goto}` : '跳转到其他场景（还没选）';
    }
    case 'link':
      return c.url ? `打开链接 ${c.url.replace(/^https?:\/\//, '').slice(0, 40)}` : '打开链接（还没填）';
    case 'sound': {
      const a = scene.assets[c.sound];
      return `播放音效${a ? `「${a.name}」` : '（还没选）'}${talk ? `，同时播放${talk}` : ''}`;
    }
    default:
      return ACTION_LABELS[c.action] || '';
  }
}

export function describeLayer(scene: Scene, d: SceneObject): LayerInfo {
  const standing = Math.abs(Math.abs(d.rotation[0]) - 90) < 30;
  let role: string;
  if (d.type === 'label') {
    const sp = findSpot(scene, d.click.spot);
    role = '文字标签';
  } else if (d.type === 'image' && d.asset && d.asset === scene.target.asset) role = '识别图底图（扫到海报后浮起的画面）';
  else if (d.type === 'image') role = standing ? '立在海报上的图片' : '平铺在海报上的图片';
  else if (d.type === 'model') role = '3D 模型';
  else if (d.type === 'video') role = d.media.chroma ? '视频（已抠掉背景色）' : '视频';
  else if (d.type === 'gif') role = 'GIF 动图';
  else role = '特效';

  const shows = (c: { action: string; targets: string[] }) => (c.action === 'show' || c.action === 'toggle' || c.action === 'replay') && c.targets.includes(d.id);
  const shownBy = scene.objects.filter((o) => o.id !== d.id && (shows(o.click) || o.events.some((e) => shows(e.do)))).map((o) => o.name);
  const appear = d.visible ? '扫到海报就出现' : shownBy.length ? `点击「${shownBy.join('」「')}」后出现` : '初始隐藏（还没有物体能让它出现）';

  const effect = clickEffect(scene, d);
  const interactive = !!effect;
  const autoCount = d.events.filter((e) => e.on !== 'click').length;
  const summary = (interactive ? `点击后：${effect}` : '只做展示，游客点它没有反应') + (autoCount ? `；另有 ${autoCount} 个自动事件` : '');
  return { role, effect, summary, appear, interactive, autoCount };
}
