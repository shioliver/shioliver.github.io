/* 编辑器顶部的「添加」工具栏：常用素材一键加入场景（对标 Kivicube 顶部工具条） */
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Box, Clapperboard, Film, FolderUp, Image as ImageIcon, ImagePlus, Loader2, Mic, Music, Shapes, Snowflake, Type } from 'lucide-react';
import { useEditorStore } from '@/stores/editor';
import { useUploadAsset } from '@/hooks/api';
import { errMsg } from '@/lib/utils';
import { MEDIA_ACCEPT, prepareMedia } from '@/lib/media';
import { Tip } from '@/components/ui/tooltip';
import { addAssetObject, addEffectObject, addLabelObject } from './actions';
import { EFFECT_LABELS } from '@/features/scene/constants';
import { EFFECT_ICON } from './typeIcons';
import type { EffectPreset } from '@/types/scene';
import { AiImageDialog } from './AiImageDialog';
import { Ai3dDialog } from './Ai3dDialog';

type Kind = 'any' | 'image' | 'model' | 'video' | 'gif' | 'audio';
const ACCEPT: Record<Kind, string> = {
  any: MEDIA_ACCEPT,
  image: 'image/png,image/jpeg,image/webp',
  model: '.glb,.gltf',
  video: 'video/mp4,video/webm,video/quicktime',
  gif: 'image/gif',
  audio: 'audio/*,.mp3,.m4a,.wav,.ogg,.aac',
};

export function AddToolbar() {
  const scene = useEditorStore((s) => s.scene)!;
  const upload = useUploadAsset();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<Kind>('any');
  const [busy, setBusy] = useState(false);
  const [aiImg, setAiImg] = useState(false);
  const [ai3d, setAi3d] = useState(false);
  const [fxMenu, setFxMenu] = useState(false);

  function pick(k: Kind) {
    setKind(k);
    requestAnimationFrame(() => fileRef.current?.click());
  }
  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let n = 0;
    for (const f of Array.from(files)) {
      try {
        const m = await prepareMedia(f);
        const a = await upload.mutateAsync({ sceneId: scene.id, file: m.blob, name: m.name, w: m.w, h: m.h, kind: m.kind });
        useEditorStore.getState().addAsset({ ...a, kind: m.kind, hash: a.hash || m.hash });
        const msg = addAssetObject(a.id);
        if (msg) toast.success(msg);
        n++;
      } catch (e) {
        toast.error(`「${f.name}」添加失败：${errMsg(e)}`);
      }
    }
    setBusy(false);
    if (n) toast.success(`已添加 ${n} 个到场景，可以拖动调整位置`);
  }
  function addNarration() {
    const st = useEditorStore.getState();
    const id = st.addSpot();
    st.set({ leftTab: 'narration' });
    st.selectSpot(id);
    toast('已新建一段讲解，在右侧填写文字');
  }

  const ITEMS: { label: string; tip: string; icon: typeof Box; run: () => void; ai?: boolean }[] = [
    { label: '文件', tip: '添加任意素材：图片、视频、GIF、3D、音频', icon: FolderUp, run: () => pick('any') },
    { label: '图片', tip: '添加图片（透明 PNG 效果最好）', icon: ImageIcon, run: () => pick('image') },
    { label: '3D', tip: '添加 3D 模型（GLB）', icon: Box, run: () => pick('model') },
    { label: '视频', tip: '添加视频（mp4 / webm，可抠绿幕）', icon: Clapperboard, run: () => pick('video') },
    { label: 'GIF', tip: '添加 GIF 动图', icon: Film, run: () => pick('gif') },
    { label: '音乐', tip: '添加音乐，默认设为背景音乐', icon: Music, run: () => pick('audio') },
    { label: '文字', tip: '添加文字标签', icon: Type, run: () => addLabelObject('') },
    { label: '讲解', tip: '新建一段五语讲解', icon: Mic, run: addNarration },
    { label: '特效', tip: '粒子与光效：雪花、花瓣、星光、彩带、烟花、光圈、光柱', icon: Snowflake, run: () => setFxMenu((v) => !v) },
    { label: '生成图片', tip: '用一句话生成图片素材', icon: ImagePlus, run: () => setAiImg(true), ai: true },
    { label: '生成 3D', tip: '用一句话生成 3D 模型', icon: Shapes, run: () => setAi3d(true), ai: true },
  ];

  return (
    <>
      <div className="glass scrollbar-none flex max-w-full items-center gap-0.5 overflow-x-auto rounded-2xl p-1 shadow-soft ring-1 ring-white" role="toolbar" aria-label="添加到场景">
        {ITEMS.map((it, i) => (
          <div key={it.label} className="flex items-center">
            {it.ai && !ITEMS[i - 1]?.ai ? <span className="mx-1 h-6 w-px bg-slate-200" /> : null}
            <Tip label={it.tip}>
              <button
                onClick={it.run}
                disabled={busy}
                className="flex h-12 w-[52px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium text-slate-600 transition hover:bg-white hover:text-foreground disabled:opacity-50"
              >
                {busy && i === 0 ? <Loader2 className="size-[18px] animate-spin" /> : <it.icon className="size-[18px] stroke-[1.75]" />}
                {it.label}
              </button>
            </Tip>
          </div>
        ))}
      </div>
      {fxMenu ? (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setFxMenu(false)} />
          <div className="absolute top-[60px] left-0 z-40 grid w-[320px] grid-cols-2 gap-1.5 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-border" role="menu" aria-label="选择特效">
            {(Object.keys(EFFECT_LABELS) as EffectPreset[]).map((k) => {
              const I = EFFECT_ICON[k];
              return (
                <button key={k} role="menuitem" onClick={() => { addEffectObject(k); setFxMenu(false); toast.success(`已添加「${EFFECT_LABELS[k]}」，点「播放预览」看效果`); }} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-muted">
                  <I className="size-4 stroke-[1.75] text-slate-500" />{EFFECT_LABELS[k]}
                </button>
              );
            })}
          </div>
        </>
      ) : null}
      <input ref={fileRef} type="file" accept={ACCEPT[kind]} multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      <AiImageDialog open={aiImg} onOpenChange={setAiImg} />
      <Ai3dDialog open={ai3d} onOpenChange={setAi3d} />
    </>
  );
}
