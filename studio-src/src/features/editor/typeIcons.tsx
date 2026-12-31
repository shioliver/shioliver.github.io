/* 物体类型 → 线性图标（编辑器里统一使用，不用表情符号） */
import { Box, CircleDashed, Clapperboard, Film, Flashlight, Flower2, Image as ImageIcon, PartyPopper, Rocket, Snowflake, Star, Type, type LucideIcon } from 'lucide-react';
import type { EffectPreset, SceneObject } from '@/types/scene';

export const EFFECT_ICON: Record<EffectPreset, LucideIcon> = {
  snow: Snowflake, petals: Flower2, sparkle: Star, confetti: PartyPopper, fireworks: Rocket, ring: CircleDashed, beam: Flashlight,
};
export function iconOf(d: Pick<SceneObject, 'type' | 'fx'>): LucideIcon {
  if (d.type === 'effect') return EFFECT_ICON[d.fx.preset] || Snowflake;
  if (d.type === 'label') return Type;
  if (d.type === 'model') return Box;
  if (d.type === 'video') return Clapperboard;
  if (d.type === 'gif') return Film;
  return ImageIcon;
}
export function ObjectTypeIcon({ d, className }: { d: Pick<SceneObject, 'type' | 'fx'>; className?: string }) {
  const I = iconOf(d);
  return <I className={className} />;
}
