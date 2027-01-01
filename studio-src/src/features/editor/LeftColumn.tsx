import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { Eye, EyeOff, ExternalLink, ImagePlus, Image as ImageIcon, Layers, Mic, Plus, Search, Share2, ShieldCheck, Smartphone, Tag, Target, Trash2, Type, Upload, Box, Film, Music, Sparkles, Wand, Lock, LockOpen, Folder, FolderPlus, ChevronDown, X, Star } from 'lucide-react';
import { useEditorStore } from '@/stores/editor';
import { useUploadAsset } from '@/hooks/api';
import { api } from '@/api';
import { prepareImage } from '@/lib/image';
import { cn, errMsg } from '@/lib/utils';
import { guideUrl } from '@/config/env';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, NativeSelect } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { sceneLangs } from '@/features/scene/normalize';
import type { LeftTab } from '@/stores/editor';
import { addAssetObject, addLabelObject, DND_ASSET, DND_LAYER, DND_SPOT } from './actions';
import { KIND_LABELS, MEDIA_ACCEPT, prepareMedia } from '@/lib/media';
import { AiImageDialog } from './AiImageDialog';
import { ObjectTypeIcon } from './typeIcons';
import { describeLayer } from './describe';
import { MyLibraryTab } from './MyLibraryTab';
import { saveToLibrary } from '@/lib/library';
import { groupSelected, renameGroup, selectGroup, setFlag, ungroup } from './arrange';
import type { Asset } from '@/types/scene';

export function SceneCard({ onQr }: { onQr: () => void }) {
  const scene = useEditorStore((s) => s.scene)!;
  const ta = scene.assets[scene.target.asset];
  const url = guideUrl(scene.slug);
  const mindOk = !!scene.target.mindUrl && scene.target.mindHash === ta?.hash;
  return (
    <Card className="shrink-0 p-4 shadow-soft">
      <div className="flex gap-3">
        {ta ? <img src={ta.src} alt="" className="size-[72px] shrink-0 rounded-2xl object-cover ring-1 ring-border" /> : <div className="size-[72px] rounded-2xl bg-muted" />}
        <div className="min-w-0 flex-1">
          <Badge variant={scene.status === 'published' ? 'soft' : 'muted'}>
            <ShieldCheck className="size-3" />
            {scene.publishedVersion ? `已发布 v${scene.publishedVersion}` : '未发布'}
          </Badge>
          <div className="mt-1 truncate text-[17px] font-bold tracking-tight">{scene.settings.name}</div>
          <div className="mt-0.5 grid grid-cols-2 gap-x-2 text-[11px] text-muted-foreground">
            <span>海报宽 {Math.round(scene.settings.printWidth * 100)} cm</span>
            <span>{scene.objects.length} 个物体</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          aria-label="复制链接"
          onClick={() => {
            navigator.clipboard?.writeText(url).then(() => toast.success('已复制导览链接'), () => toast(url));
          }}
        >
          <Share2 />
        </Button>
        <Button className="flex-1" onClick={onQr}>
          <Smartphone />
          手机扫码预览
        </Button>
        <Button variant="secondary" size="icon" aria-label="新窗口打开" onClick={() => window.open(url, '_blank')}>
          <ExternalLink />
        </Button>
      </div>
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-muted/70 p-2.5">
        <div className="rounded-xl bg-white p-1.5">
          <QRCodeSVG value={url} size={60} fgColor="#0b1220" />
        </div>
        <dl className="grid min-w-0 gap-1 text-[11px]">
          <div><dt className="inline text-muted-foreground">导览编号 </dt><dd className="inline font-semibold">{scene.slug}</dd></div>
          <div><dt className="inline text-muted-foreground">讲解 </dt><dd className="inline font-semibold">{scene.narration.spots.length} 段 · {sceneLangs(scene).length} 种语言</dd></div>
          <div><dt className="inline text-muted-foreground">识别数据 </dt><dd className={cn('inline font-semibold', mindOk ? 'text-emerald-600' : 'text-amber-600')}>{mindOk ? '已生成' : '发布时生成'}</dd></div>
        </dl>
      </div>
    </Card>
  );
}

function assetInUse(id: string) {
  const s = useEditorStore.getState().scene;
  return !!s && (s.target.asset === id || s.settings.bgm === id || s.settings.landing.bg === id || s.objects.some((o) => o.asset === id || o.click.card === id || o.click.sound === id));
}

function ImagesTab() {
  const scene = useEditorStore((s) => s.scene)!;
  const upload = useUploadAsset();
  const fileRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const list = Object.values(scene.assets).filter((a) => !q || a.name.includes(q));
  const [aiOpen, setAiOpen] = useState(false);
  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let n = 0;
    for (const f of Array.from(files)) {
      try {
        const m = await prepareMedia(f);
        const a = await upload.mutateAsync({ sceneId: scene.id, file: m.blob, name: m.name, w: m.w, h: m.h, kind: m.kind });
        useEditorStore.getState().addAsset({ ...a, kind: m.kind, hash: a.hash || m.hash });
        n++;
      } catch (e) {
        toast.error(`「${f.name}」上传失败：${errMsg(e)}`);
      }
    }
    setBusy(false);
    if (n) toast.success(`已上传 ${n} 个素材，点击或拖进画面使用`);
  }
  return (
    <div className="space-y-3">
      <input ref={fileRef} type="file" accept={MEDIA_ACCEPT} multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => fileRef.current?.click()} disabled={busy}>
          <Upload />
          {busy ? '上传中…' : '上传素材'}
        </Button>
        <Button variant="soft" onClick={() => setAiOpen(true)}>
          <ImagePlus />
          生成图片
        </Button>
      </div>
      <AiImageDialog open={aiOpen} onOpenChange={setAiOpen} />
      <div className="relative">
        <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索素材" className="pl-8" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {list.map((a) => (
          <div
            key={a.id}
            draggable
            onDragStart={(e) => { e.dataTransfer.setData(DND_ASSET, a.id); e.dataTransfer.effectAllowed = 'copy'; }}
            onClick={() => { const msg = addAssetObject(a.id); if (msg) toast.success(msg); }}
            title={`${a.name}（点击添加 / 拖进画面）`}
            className="group relative aspect-square cursor-grab overflow-hidden rounded-2xl bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:14px_14px] ring-1 ring-border transition hover:ring-2 hover:ring-primary"
          >
            <AssetThumb a={a} />
            {a.kind && a.kind !== 'image' ? <span className="absolute top-1.5 right-1.5 rounded-full bg-slate-900/70 px-1.5 text-[10px] text-white group-hover:hidden">{KIND_LABELS[a.kind]}</span> : null}
            {a.id === scene.settings.bgm ? <span className="absolute bottom-6 left-1.5 rounded-full bg-emerald-600 px-1.5 text-[10px] text-white">背景音乐</span> : null}
            <span className="absolute inset-x-0 bottom-0 truncate bg-white/90 px-2 py-1 text-[10.5px]">{a.name}</span>
            {a.id === scene.target.asset ? <span className="absolute top-1.5 left-1.5 rounded-full bg-primary px-1.5 text-[10px] text-white">识别图</span> : null}
            <button
              className="absolute right-1.5 bottom-7 hidden size-6 place-items-center rounded-full bg-slate-900/60 text-white group-hover:grid"
              aria-label="收藏到我的素材"
              title="收藏到我的素材（所有项目都能用）"
              onClick={async (e) => {
                e.stopPropagation();
                const ok = await saveToLibrary(a);
                toast(ok ? `已收藏「${a.name}」到我的素材` : '这个素材已经在我的素材里了');
              }}
            >
              <Star className="size-3.5" />
            </button>
            <button
              className="absolute top-1.5 right-1.5 hidden size-6 place-items-center rounded-full bg-slate-900/60 text-white group-hover:grid"
              aria-label="删除素材"
              onClick={async (e) => {
                e.stopPropagation();
                if (assetInUse(a.id)) return toast('这个素材正在被使用，先删除或替换用到它的地方');
                try {
                  await api.deleteAsset(scene.id, a.id);
                  useEditorStore.getState().removeAsset(a.id);
                } catch (er) {
                  toast.error(errMsg(er));
                }
              }}
            >
              <Trash2 className="size-3" />
            </button>
          </div>
        ))}
      </div>
      <p className="rounded-2xl bg-muted/70 p-3 text-[11px] leading-relaxed text-muted-foreground">支持图片、GIF、视频（mp4 / webm）、GLB 模型和音频。透明背景 PNG 和透明 webm 效果最好。点击素材 = 放到海报中心，拖进画面 = 放到鼠标位置，点击音频 = 设为背景音乐。</p>
    </div>
  );
}

function LabelsTab() {
  const scene = useEditorStore((s) => s.scene)!;
  return (
    <div className="space-y-2">
      <p className="text-[11px] leading-relaxed text-muted-foreground">标签是始终朝向手机镜头的气泡，文字会跟随游客选择的语言切换。</p>
      <Button variant="soft" className="w-full" draggable onDragStart={(e) => e.dataTransfer.setData(DND_SPOT, '_')} onClick={() => addLabelObject('')}>
        <Type />
        空白文字标签
      </Button>
      {scene.narration.spots.map((s) => {
        const n = scene.objects.filter((o) => o.type === 'label' && o.click.spot === s.id).length;
        return (
          <button
            key={s.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData(DND_SPOT, s.id)}
            onClick={() => addLabelObject(s.id)}
            className="flex w-full items-center gap-2.5 rounded-2xl bg-white px-3 py-2.5 text-left text-sm ring-1 ring-border transition hover:ring-primary"
          >
            <span className="grid size-7 place-items-center rounded-full text-sm" style={{ background: s.color + '22' }}>{s.icon}</span>
            <span className="min-w-0 flex-1 truncate">{s.name.zh || s.id}</span>
            {n ? <Badge variant="muted">{n}</Badge> : <Plus className="size-3.5 text-muted-foreground" />}
          </button>
        );
      })}
    </div>
  );
}

function NarrationTab() {
  const scene = useEditorStore((s) => s.scene)!;
  const selectedSpotId = useEditorStore((s) => s.selectedSpotId);
  const st = useEditorStore.getState;
  return (
    <div className="space-y-2.5">
      <div>
        <div className="mb-1 text-[11px] text-muted-foreground">开场讲解（扫到海报后自动播放）</div>
        <NativeSelect value={scene.narration.intro} onChange={(e) => st().setIntro(e.target.value)}>
          <option value="">（不播放）</option>
          {scene.narration.spots.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.name.zh}</option>)}
        </NativeSelect>
      </div>
      {scene.narration.spots.map((s) => {
        const langs = sceneLangs(scene);
        const filled = langs.filter((k) => (s.text[k] || '').trim()).length;
        return (
          <button
            key={s.id}
            onClick={() => { st().select(null); st().selectSpot(s.id); }}
            className={cn('flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm ring-1 transition', s.id === selectedSpotId ? 'bg-accent ring-primary' : 'bg-white ring-border hover:ring-primary')}
          >
            <span className="grid size-7 place-items-center rounded-full text-sm" style={{ background: s.color + '22' }}>{s.icon}</span>
            <span className="min-w-0 flex-1 truncate">{s.name.zh || s.id}</span>
            <span className={cn('text-[11px] tabular-nums', filled === langs.length ? 'text-emerald-600' : 'text-amber-600')}>{filled}/{langs.length}</span>
          </button>
        );
      })}
      <Button variant="soft" className="w-full" onClick={() => { st().select(null); st().addSpot(); }}>
        <Plus />
        新增讲解
      </Button>
    </div>
  );
}

function TargetTab() {
  const scene = useEditorStore((s) => s.scene)!;
  const upload = useUploadAsset();
  const fileRef = useRef<HTMLInputElement>(null);
  const ta = scene.assets[scene.target.asset];
  const mindOk = !!scene.target.mindUrl && scene.target.mindHash === ta?.hash;
  async function replace(f: File | undefined) {
    if (!f) return;
    try {
      const img = await prepareImage(f, 1200, true);
      const a = await upload.mutateAsync({ sceneId: scene.id, file: img.blob, name: '识别图·' + img.name, w: img.w, h: img.h });
      const st = useEditorStore.getState();
      st.addAsset({ ...a, hash: a.hash || img.hash });
      st.patchTarget({ asset: a.id, mindUrl: '', mindHash: '' });
      toast.success('已更换识别图。海报上要印同一张图，发布时会重新生成识别数据');
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  return (
    <div className="space-y-3">
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { replace(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="overflow-hidden rounded-2xl ring-1 ring-border">{ta ? <img src={ta.src} alt="" className="w-full" /> : null}</div>
      <Button className="w-full" variant="secondary" onClick={() => fileRef.current?.click()}>
        <ImagePlus />
        更换识别图
      </Button>
      <div className="flex items-center gap-2 text-xs">
        <span className="text-muted-foreground">打印宽度</span>
        <Input type="number" step={0.05} min={0.1} value={scene.settings.printWidth} onChange={(e) => useEditorStore.getState().patchSettings({ printWidth: Math.max(0.05, parseFloat(e.target.value) || 0.6) })} className="h-8 w-20" />
        <span className="text-muted-foreground">米</span>
      </div>
      <p className="rounded-2xl bg-muted/70 p-3 text-[11px] leading-relaxed text-muted-foreground">
        手机扫的就是这张图。场景以它的中心为原点、宽度为 1 摆放。<br />识别数据：<b className={mindOk ? 'text-emerald-600' : 'text-amber-600'}>{mindOk ? '已生成，手机打开免等待' : '发布时自动生成'}</b>。图案细节越丰富、对比越强，识别越稳。
      </p>
    </div>
  );
}

export function LibraryCard() {
  const tab = useEditorStore((s) => s.leftTab);
  return (
    <Card className="flex min-h-0 flex-1 flex-col p-4 shadow-soft">
      <Tabs value={tab} onValueChange={(v) => useEditorStore.getState().set({ leftTab: v as LeftTab })} className="flex min-h-0 flex-1 flex-col">
        <TabsList>
          <TabsTrigger value="images"><ImageIcon />素材</TabsTrigger>
          <TabsTrigger value="mine"><Star />我的</TabsTrigger>
          <TabsTrigger value="labels"><Tag />标签</TabsTrigger>
          <TabsTrigger value="narration"><Mic />讲解</TabsTrigger>
          <TabsTrigger value="target"><Target />识别图</TabsTrigger>
        </TabsList>
        <div className="scrollbar-thin -mx-1 mt-3 min-h-0 flex-1 overflow-y-auto px-1">
          <TabsContent value="images"><ImagesTab /></TabsContent>
          <TabsContent value="mine"><MyLibraryTab /></TabsContent>
          <TabsContent value="labels"><LabelsTab /></TabsContent>
          <TabsContent value="narration"><NarrationTab /></TabsContent>
          <TabsContent value="target"><TargetTab /></TabsContent>
        </div>
      </Tabs>
    </Card>
  );
}

export function LayersCard() {
  const scene = useEditorStore((s) => s.scene)!;
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const [editing, setEditing] = useState<string | null>(null);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const st = useEditorStore.getState;
  const groups = [...new Set(scene.objects.map((o) => o.group).filter(Boolean))];
  const loose = scene.objects.filter((o) => !o.group);
  const many = selectedIds.length > 1;

  const Row = ({ o, i }: { o: (typeof scene.objects)[number]; i: number }) => {
    const info = describeLayer(scene, o);
    const sel = selectedIds.includes(o.id);
    return (
      <div
        draggable={editing !== o.id && !o.locked}
        onDragStart={(e) => e.dataTransfer.setData(DND_LAYER, o.id)}
        onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes(DND_LAYER)) e.preventDefault(); }}
        onDrop={(e) => {
          const from = e.dataTransfer.getData(DND_LAYER);
          if (!from || from === o.id) return;
          st().moveObject(from, o.id);
          if (o.group) st().patchObject(from, { group: o.group });
        }}
        onClick={(e) => st().select(o.id, e.shiftKey || e.ctrlKey || e.metaKey)}
        onDoubleClick={() => setEditing(o.id)}
        title={`${info.role}｜${info.summary}${o.note ? '｜' + o.note : ''}`}
        className={cn('group/row flex cursor-pointer items-start gap-2 rounded-xl px-2 py-1.5 text-xs transition', sel ? 'bg-accent text-accent-foreground' : 'hover:bg-muted', o.hidden && 'opacity-50')}
      >
        <span className="mt-0.5 w-4 text-center text-[10px] text-muted-foreground tabular-nums">{i + 1}</span>
        <ObjectTypeIcon d={o} className="mt-0.5 size-3.5 shrink-0 stroke-[1.75]" />
        {editing === o.id ? (
          <input
            autoFocus
            defaultValue={o.name}
            className="h-6 min-w-0 flex-1 rounded border border-primary px-1 outline-none"
            onBlur={(e) => { st().patchObject(o.id, { name: e.target.value || o.name }); setEditing(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(null); }}
          />
        ) : (
          <span className="min-w-0 flex-1">
            <span className={cn('block truncate', sel && 'font-semibold')}>{o.name}</span>
            <span className={cn('block truncate text-[10.5px]', info.interactive ? 'text-primary' : 'text-muted-foreground')}>
              {o.note || (info.interactive ? info.effect : info.role)}
            </span>
          </span>
        )}
        <span className="mt-0.5 flex shrink-0 items-center gap-1">
          <button aria-label={o.locked ? '解锁' : '锁定'} title={o.locked ? '已锁定，点击解锁' : '锁定（不能点选和拖动）'} className={cn('text-muted-foreground', o.locked ? 'opacity-100' : 'opacity-0 group-hover/row:opacity-60')} onClick={(e) => { e.stopPropagation(); setFlag([o.id], 'locked', !o.locked); }}>
            {o.locked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
          </button>
          <button aria-label={o.hidden ? '在编辑器中显示' : '在编辑器中隐藏'} title={o.hidden ? '编辑器中已隐藏（手机上照常显示）' : '在编辑器中隐藏（手机上照常显示）'} className={cn('text-muted-foreground', o.hidden ? 'opacity-100' : 'opacity-0 group-hover/row:opacity-60')} onClick={(e) => { e.stopPropagation(); setFlag([o.id], 'hidden', !o.hidden); }}>
            {o.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
        </span>
      </div>
    );
  };
  const idx = (id: string) => scene.objects.findIndex((o) => o.id === id);

  return (
    <Card className="flex max-h-[45%] min-h-[180px] shrink-0 flex-col p-4 shadow-soft">
      <div className="mb-2 flex items-center gap-2">
        <div className="flex flex-1 items-center gap-2 text-sm font-semibold"><Layers className="size-4 text-primary" />图层</div>
        {many ? (
          <button onClick={() => groupSelected()} className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-primary hover:bg-accent" title="把选中的物体放进一个分组">
            <FolderPlus className="size-3.5" />成组
          </button>
        ) : null}
        <span className="text-[11px] text-muted-foreground">{scene.objects.length} 个</span>
      </div>
      <p className="mb-1.5 text-[10.5px] text-muted-foreground">Shift / Ctrl 点击多选 · 双击改名 · 拖动排序</p>
      <div className="scrollbar-thin -mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
        {groups.map((g) => {
          const items = scene.objects.filter((o) => o.group === g);
          const allLocked = items.every((o) => o.locked), allHidden = items.every((o) => o.hidden);
          return (
            <div key={g} className="rounded-xl bg-muted/40 p-1">
              <div className="group/g flex items-center gap-1.5 px-1.5 py-1 text-xs font-semibold text-slate-700">
                <button aria-label={folded[g] ? '展开' : '收起'} onClick={() => setFolded({ ...folded, [g]: !folded[g] })} className="text-slate-400"><ChevronDown className={cn('size-3.5 transition', folded[g] && '-rotate-90')} /></button>
                <Folder className="size-3.5 text-slate-500" />
                <button onClick={() => selectGroup(g)} onDoubleClick={() => { const n = window.prompt('分组名称', g); if (n) renameGroup(g, n); }} className="min-w-0 flex-1 truncate text-left" title="点击选中整组，双击改名">{g}</button>
                <span className="text-[10px] font-normal text-muted-foreground">{items.length}</span>
                <button aria-label="锁定整组" title={allLocked ? '解锁整组' : '锁定整组'} onClick={() => setFlag(items.map((o) => o.id), 'locked', !allLocked)} className="text-muted-foreground opacity-60">{allLocked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}</button>
                <button aria-label="隐藏整组" title={allHidden ? '显示整组' : '在编辑器中隐藏整组'} onClick={() => setFlag(items.map((o) => o.id), 'hidden', !allHidden)} className="text-muted-foreground opacity-60">{allHidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}</button>
                <button aria-label="取消分组" title="取消分组" onClick={() => ungroup(g)} className="text-muted-foreground opacity-0 group-hover/g:opacity-60"><X className="size-3.5" /></button>
              </div>
              {!folded[g] ? <div className="space-y-0.5 pl-3">{items.map((o) => <Row key={o.id} o={o} i={idx(o.id)} />)}</div> : null}
            </div>
          );
        })}
        {loose.map((o) => <Row key={o.id} o={o} i={idx(o.id)} />)}
        {!scene.objects.length ? <p className="py-4 text-center text-xs text-muted-foreground">还没有物体，从顶部工具栏添加</p> : null}
      </div>
    </Card>
  );
}

function AssetThumb({ a }: { a: Asset }) {
  const kind = a.kind || 'image';
  if (kind === 'image' || kind === 'gif') return <img src={a.src} alt="" className="pointer-events-none h-full w-full object-contain" />;
  if (kind === 'video') return <video src={a.src} muted playsInline preload="metadata" className="pointer-events-none h-full w-full object-contain" />;
  const Icon = kind === 'model' ? Box : kind === 'audio' ? Music : Film;
  return (
    <div className="pointer-events-none grid h-full w-full place-items-center bg-white text-slate-400">
      <Icon className="size-8" />
    </div>
  );
}
