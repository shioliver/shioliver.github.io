/* 物体类型 → 线性图标（编辑器里统一使用，不用表情符号） */
import { Box, Clapperboard, Film, Image as ImageIcon, Type, type LucideIcon } from 'lucide-react';
import type { SceneObject } from '@/types/scene';

export function iconOf(d: Pick<SceneObject, 'type'>): LucideIcon {
  if (d.type === 'label') return Type;
  if (d.type === 'model') return Box;
  if (d.type === 'video') return Clapperboard;
  if (d.type === 'gif') return Film;
  return ImageIcon;
}
export function ObjectTypeIcon({ d, className }: { d: Pick<SceneObject, 'type'>; className?: string }) {
  const I = iconOf(d);
  return <I className={className} />;
}
