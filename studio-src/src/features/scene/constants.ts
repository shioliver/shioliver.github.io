import type { ActionType, EnterType, LangKey, LoopType } from '@/types/scene';

export const LANG_NAMES: Record<LangKey, string> = { zh: '中文', en: 'English', fr: 'Français', pt: 'Português', ar: 'العربية' };
export const LANG_SHORT: Record<LangKey, string> = { zh: '中', en: 'EN', fr: 'FR', pt: 'PT', ar: 'عربي' };
export const TTS_TAGS: Record<LangKey, string> = { zh: 'zh-CN', en: 'en-US', fr: 'fr-FR', pt: 'pt-PT', ar: 'ar-SA' };
export const LANG_COLORS: Record<LangKey, string> = { zh: '#1f6bff', en: '#22b8cf', fr: '#7c5cff', pt: '#f59f00', ar: '#12b886' };

export const ENTER_LABELS: Record<EnterType, string> = {
  none: '无', fade: '淡入', pop: '弹出', rise: '从下升起', drop: '从上落下', spin: '旋转出现', unfold: '平放展开立起',
};
export const LOOP_LABELS: Record<LoopType, string> = { none: '无', bob: '上下浮动', spin: '原地旋转', pulse: '呼吸缩放', sway: '左右摇摆' };
export const ACTION_LABELS: Record<ActionType, string> = {
  none: '无', card: '弹出卡片 + 讲解', narrate: '播放讲解', show: '显示物体', hide: '隐藏物体', toggle: '显示 / 隐藏切换', link: '打开链接', sound: '播放音效',
};

export const OBJECT_TYPE_LABELS: Record<'image' | 'label' | 'model' | 'video' | 'gif' | 'effect', string> = { image: '图片', label: '标签', model: '3D 模型', video: '视频', gif: 'GIF 动图', effect: '特效' };
export const EFFECT_LABELS: Record<'snow' | 'petals' | 'sparkle' | 'confetti' | 'fireworks' | 'ring' | 'beam', string> = { snow: '雪花飘落', petals: '花瓣飘落', sparkle: '星光闪烁', confetti: '彩带庆祝', fireworks: '烟花', ring: '光圈扩散', beam: '光柱' };
export const EFFECT_ICONS: Record<keyof typeof EFFECT_LABELS, string> = { snow: '❄️', petals: '🌸', sparkle: '✨', confetti: '🎉', fireworks: '🎆', ring: '⭕', beam: '🔦' };
