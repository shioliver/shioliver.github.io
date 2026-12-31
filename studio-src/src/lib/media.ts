/* 上传素材前的处理：识别类型、读取尺寸、压缩图片、检查大小 */
import type { AssetKind } from '@/types/scene';
import { blobToDataUrl, hashString, loadImage, prepareImage } from './image';

export interface PreparedMedia {
  kind: AssetKind;
  blob: Blob;
  name: string;
  w: number;
  h: number;
  hash: string;
}

export const MEDIA_ACCEPT = 'image/*,video/mp4,video/webm,video/quicktime,audio/*,.glb,.gltf';
const LIMIT_MB: Record<AssetKind, number> = { image: 15, gif: 10, video: 30, model: 30, audio: 15 };
export const KIND_LABELS: Record<AssetKind, string> = { image: '图片', gif: 'GIF 动图', video: '视频', model: '3D 模型', audio: '音频' };

export function detectKind(f: File): AssetKind | null {
  const n = f.name.toLowerCase();
  if (n.endsWith('.glb') || n.endsWith('.gltf')) return 'model';
  if (f.type === 'image/gif' || n.endsWith('.gif')) return 'gif';
  if (f.type.startsWith('image/')) return 'image';
  if (f.type.startsWith('video/') || /\.(mp4|webm|mov)$/.test(n)) return 'video';
  if (f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|aac)$/.test(n)) return 'audio';
  return null;
}

function videoSize(url: string): Promise<{ w: number; h: number }> {
  return new Promise((res) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => res({ w: v.videoWidth || 16, h: v.videoHeight || 9 });
    v.onerror = () => res({ w: 16, h: 9 });
    v.src = url;
  });
}
async function sampleHash(b: Blob) {
  const head = await blobToDataUrl(b.slice(0, 200_000));
  return hashString(head + ':' + b.size);
}

export async function prepareMedia(f: File): Promise<PreparedMedia> {
  const kind = detectKind(f);
  if (!kind) throw new Error('不支持这种文件，请上传图片、GIF、视频（mp4/webm）、音频或 GLB 模型');
  const name = f.name.replace(/\.[^.]+$/, '') || KIND_LABELS[kind];
  if (f.size > LIMIT_MB[kind] * 1024 * 1024) throw new Error(`${KIND_LABELS[kind]}不能超过 ${LIMIT_MB[kind]} MB`);
  if (kind === 'image') {
    const p = await prepareImage(f, 1024);
    return { kind, blob: p.blob, name: p.name, w: p.w, h: p.h, hash: p.hash };
  }
  if (kind === 'gif') {
    const url = URL.createObjectURL(f);
    try {
      const im = await loadImage(url);
      return { kind, blob: f, name, w: im.naturalWidth || 1, h: im.naturalHeight || 1, hash: await sampleHash(f) };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (kind === 'video') {
    const url = URL.createObjectURL(f);
    try {
      const s = await videoSize(url);
      return { kind, blob: f, name, w: s.w, h: s.h, hash: await sampleHash(f) };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (kind === 'model') {
    if (f.name.toLowerCase().endsWith('.gltf')) {
      const txt = await f.text();
      if (/"uri"\s*:\s*"(?!data:)/.test(txt)) throw new Error('这个 .gltf 引用了外部文件，请导出成单个 .glb 再上传');
    }
    return { kind, blob: f.type ? f : new Blob([f], { type: 'model/gltf-binary' }), name, w: 1, h: 1, hash: await sampleHash(f) };
  }
  return { kind, blob: f, name, w: 0, h: 0, hash: await sampleHash(f) };
}
