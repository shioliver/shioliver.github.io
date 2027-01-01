/* 素材缩略图（本项目素材、我的收藏共用） */
import { Box, Film, Music } from 'lucide-react';
import type { Asset } from '@/types/scene';

export function AssetThumb({ a }: { a: Pick<Asset, 'src' | 'kind'> }) {
  const k = a.kind || 'image';
  if (k === 'image' || k === 'gif') return <img src={a.src} alt="" loading="lazy" className="pointer-events-none h-full w-full object-contain" />;
  if (k === 'video') return <video src={a.src} muted playsInline preload="metadata" className="pointer-events-none h-full w-full object-contain" />;
  const I = k === 'model' ? Box : k === 'audio' ? Music : Film;
  return <div className="pointer-events-none grid h-full w-full place-items-center bg-white text-slate-400"><I className="size-8" /></div>;
}
