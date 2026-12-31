import { useEffect, useRef, useState, type RefObject } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Check, Crosshair, Globe, Grid3x3, Image as ImageIcon, Loader2, Maximize2, Move, Play, Redo2, RotateCw, Send, ShieldCheck, Smartphone, Square, Undo2, ZoomIn, ZoomOut, Copy, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageError, PageLoader } from '@/components/PageLoader';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { useSaveScene, useScene } from '@/hooks/api';
import { useEditorStore, type TransformTool } from '@/stores/editor';
import { Viewport, type CameraView, type ViewportHandle } from '@/features/editor/Viewport';
import { LayersCard, LibraryCard, SceneCard } from '@/features/editor/LeftColumn';
import { RightPanel } from '@/features/editor/RightPanel';
import { AddToolbar } from '@/features/editor/AddToolbar';
import { ActionPreviewDialog, CheckDialog, PublishDialog, QrDialog } from '@/features/editor/dialogs';
import { LANG_NAMES } from '@/features/scene/constants';
import { LANG_KEYS, type LangKey, type SceneObject } from '@/types/scene';
import { absoluteUrl } from '@/config/env';
import { cn, errMsg } from '@/lib/utils';

/** 修改后 1.5 秒自动保存 */
function useAutosave() {
  const rev = useEditorStore((s) => s.rev);
  const savedRev = useEditorStore((s) => s.savedRev);
  const save = useSaveScene();
  const busy = useRef(false);
  useEffect(() => {
    if (rev === savedRev) return;
    const t = window.setTimeout(async () => {
      if (busy.current) return;
      const st = useEditorStore.getState();
      if (!st.scene) return;
      busy.current = true;
      const r = st.rev;
      try {
        const saved = await save.mutateAsync(st.scene);
        useEditorStore.getState().markSaved(saved.updatedAt, r);
      } catch (e) {
        toast.error('自动保存失败：' + errMsg(e));
      } finally {
        busy.current = false;
      }
    }, 1500);
    return () => window.clearTimeout(t);
  }, [rev, savedRev, save]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      const s = useEditorStore.getState();
      if (s.rev !== s.savedRev) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  return save.isPending;
}

function useHotkeys(vp: RefObject<ViewportHandle>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
      if (document.querySelector('[role="dialog"]')) return;
      const st = useEditorStore.getState();
      const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) st.redo(); else st.undo(); }
      else if (mod && k === 'y') { e.preventDefault(); st.redo(); }
      else if (mod && k === 'd') { e.preventDefault(); if (st.selectedId) st.duplicateObject(st.selectedId); }
      else if (mod) return;
      else if (k === 'w') st.set({ tool: 'translate' });
      else if (k === 'e') st.set({ tool: 'rotate' });
      else if (k === 'r') st.set({ tool: 'scale' });
      else if (k === 'f') vp.current?.focusSelected();
      else if ((k === 'delete' || k === 'backspace') && st.selectedId) st.removeObject(st.selectedId);
      else if (k === 'escape') st.select(null);
      else if (k === ' ') { e.preventDefault(); st.set({ playing: !st.playing }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [vp]);
}

function RoundBtn({ label, active, onClick, children, disabled }: { label: string; active?: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <Tip label={label} side="left">
      <button
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn('grid size-10 place-items-center rounded-full shadow-soft transition disabled:opacity-40 [&_svg]:size-[18px]', active ? 'bg-primary text-white shadow-float' : 'glass text-slate-600 ring-1 ring-white hover:text-foreground')}
      >
        {children}
      </button>
    </Tip>
  );
}

export default function EditorPage() {
  const { sceneId = '' } = useParams();
  const q = useScene(sceneId);
  const scene = useEditorStore((s) => s.scene);
  const tool = useEditorStore((s) => s.tool);
  const playing = useEditorStore((s) => s.playing);
  const showGrid = useEditorStore((s) => s.showGrid);
  const showPoster = useEditorStore((s) => s.showPoster);
  const lang = useEditorStore((s) => s.lang);
  const space = useEditorStore((s) => s.space);
  const selectedId = useEditorStore((s) => s.selectedId);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const dirty = useEditorStore((s) => s.rev !== s.savedRev);
  const savedAt = useEditorStore((s) => s.savedAt);
  const saving = useAutosave();
  const saveNow = useSaveScene();
  const vp = useRef<ViewportHandle>(null);
  useHotkeys(vp);
  const [view, setView] = useState<CameraView>('persp');
  const [preview, setPreview] = useState<SceneObject | null>(null);
  const [dlg, setDlg] = useState<'publish' | 'check' | 'qr' | null>(null);
  const navTo = useNavigate();

  useEffect(() => {
    if (q.data && useEditorStore.getState().scene?.id !== q.data.id) useEditorStore.getState().load(q.data);
  }, [q.data]);

  const ready = !!scene && scene.id === sceneId;
  const st = useEditorStore.getState;
  const saveText = saving ? '保存中…' : dirty ? '有未保存修改' : savedAt ? `已保存 ${new Date(savedAt).toTimeString().slice(0, 5)}` : '';

  const actions = ready ? (
    <div className="flex items-center gap-2">
      <span className="hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
        {saving ? <Loader2 className="size-3.5 animate-spin" /> : dirty ? <span className="size-2 rounded-full bg-amber-400" /> : <Check className="size-3.5 text-emerald-500" />}
        {saveText}
      </span>
      <Tip label="发布前检查"><Button variant="ghost" size="icon" aria-label="场景检查" onClick={() => setDlg('check')}><ShieldCheck /></Button></Tip>
      <Button variant="secondary" onClick={async () => {
        const s0 = useEditorStore.getState();
        if (s0.scene && s0.rev !== s0.savedRev) {
          try { const saved = await saveNow.mutateAsync(s0.scene); useEditorStore.getState().markSaved(saved.updatedAt, s0.rev); } catch { /* 预览页会读取最近一次保存 */ }
        }
        navTo(`/guide?scene=${scene.id}`);
      }}><Smartphone />预览</Button>
      <Button onClick={() => setDlg('publish')}><Send />发布</Button>
    </div>
  ) : null;

  if (q.isError) return <AppShell><PageError error={q.error} onRetry={() => q.refetch()} /></AppShell>;
  if (!ready) return <AppShell fullHeight><PageLoader text="正在载入场景…" /></AppShell>;

  const TOOLS: [TransformTool, string, React.ReactNode][] = [
    ['translate', '移动 (W)', <Move key="m" />],
    ['rotate', '旋转 (E)', <RotateCw key="r" />],
    ['scale', '缩放 (R)', <Maximize2 key="s" />],
  ];
  return (
    <AppShell fullHeight actions={actions}>
      <div className="bg-dots relative h-full min-h-[560px] overflow-hidden rounded-[32px] bg-[#f3f6fb] ring-1 ring-white shadow-soft">
        <Viewport ref={vp} onAction={(d) => setPreview(d)} />

        {/* 左侧：场景卡 + 素材库 + 图层 */}
        <div className="absolute top-5 bottom-5 left-5 flex w-[296px] flex-col gap-4">
          <SceneCard onQr={() => setDlg('qr')} />
          <LibraryCard />
          <LayersCard />
        </div>

        {/* 画面顶部：添加素材 */}
        <div className="absolute top-5 right-[396px] left-[336px] z-10 flex">
          <AddToolbar />
        </div>

        {/* 工具栏下方：视角与显示 */}
        <div className="absolute top-[88px] left-[336px] flex items-center gap-2">
          <div className="glass flex items-center gap-1 rounded-full p-1 shadow-soft ring-1 ring-white">
            {([['persp', '透视'], ['top', '俯视'], ['phone', '手机视角']] as [CameraView, string][]).map(([k, label]) => (
              <button key={k} onClick={() => { setView(k); vp.current?.setView(k); }} className={cn('h-8 rounded-full px-3 text-xs font-medium transition', view === k ? 'bg-ink text-white' : 'text-slate-600 hover:bg-white')}>
                {label}
              </button>
            ))}
          </div>
          <Tip label="网格"><button aria-label="网格" onClick={() => st().set({ showGrid: !showGrid })} className={cn('grid size-10 place-items-center rounded-full shadow-soft', showGrid ? 'bg-white text-primary' : 'glass text-slate-400')}><Grid3x3 className="size-4" /></button></Tip>
          <Tip label="识别图"><button aria-label="识别图" onClick={() => st().set({ showPoster: !showPoster })} className={cn('grid size-10 place-items-center rounded-full shadow-soft', showPoster ? 'bg-white text-primary' : 'glass text-slate-400')}><ImageIcon className="size-4" /></button></Tip>
          <label className="glass flex h-10 items-center gap-1.5 rounded-full px-3 text-xs shadow-soft ring-1 ring-white">
            <Globe className="size-4 text-primary" />
            <select value={lang} onChange={(e) => st().set({ lang: e.target.value as LangKey })} className="bg-transparent outline-none">
              {LANG_KEYS.map((k) => <option key={k} value={k}>{LANG_NAMES[k]}</option>)}
            </select>
          </label>
        </div>

        {/* 画面右上：撤销重做 */}
        <div className="absolute top-[88px] right-[396px] flex gap-2">
          <RoundBtn label="撤销 Ctrl+Z" onClick={() => st().undo()} disabled={!canUndo}><Undo2 /></RoundBtn>
          <RoundBtn label="重做 Ctrl+Y" onClick={() => st().redo()} disabled={!canRedo}><Redo2 /></RoundBtn>
        </div>

        {/* 画面右侧：变换工具与缩放（参考 Healix 的竖排圆形按钮） */}
        <div className="absolute top-1/2 right-[396px] flex -translate-y-1/2 flex-col gap-2.5">
          {TOOLS.map(([k, label, icon]) => (
            <RoundBtn key={k} label={label} active={tool === k} onClick={() => st().set({ tool: k })}>{icon}</RoundBtn>
          ))}
          <RoundBtn label={space === 'world' ? '坐标轴：海报方向' : '坐标轴：物体方向'} onClick={() => st().set({ space: space === 'world' ? 'local' : 'world' })}>
            <span className="text-[11px] font-bold">{space === 'world' ? '世' : '本'}</span>
          </RoundBtn>
          <div className="h-2" />
          <RoundBtn label="放大" onClick={() => vp.current?.zoom(0.85)}><ZoomIn /></RoundBtn>
          <RoundBtn label="缩小" onClick={() => vp.current?.zoom(1.18)}><ZoomOut /></RoundBtn>
          <RoundBtn label="聚焦选中 (F)" onClick={() => vp.current?.focusSelected()} disabled={!selectedId}><Crosshair /></RoundBtn>
        </div>

        {/* 右侧：属性面板 */}
        <div className="absolute top-5 right-5 bottom-5 w-[356px]">
          <RightPanel onPreview={(d) => setPreview(d)} />
        </div>

        {/* 底部：播放预览 */}
        <div className="pointer-events-none absolute right-[396px] bottom-5 left-[336px] flex justify-center">
          <div className="glass pointer-events-auto flex items-center gap-2 rounded-full p-1.5 pr-4 shadow-soft ring-1 ring-white">
            <Button onClick={() => st().set({ playing: !playing })} variant={playing ? 'dark' : 'default'}>
              {playing ? <Square /> : <Play />}
              {playing ? '停止' : '播放预览'}
            </Button>
            <span className="text-xs text-muted-foreground">{playing ? '播放中：可以直接点击物体测试交互' : '模拟手机扫到海报后的效果（空格键）'}</span>
            {selectedId && !playing ? (
              <>
                <span className="mx-1 h-5 w-px bg-border" />
                <Tip label="复制 Ctrl+D"><Button variant="ghost" size="iconSm" aria-label="复制" onClick={() => st().duplicateObject(selectedId)}><Copy /></Button></Tip>
                <Tip label="删除 Delete"><Button variant="ghost" size="iconSm" aria-label="删除" onClick={() => st().removeObject(selectedId)}><Trash2 /></Button></Tip>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <PublishDialog open={dlg === 'publish'} onOpenChange={(v) => setDlg(v ? 'publish' : null)} />
      <CheckDialog open={dlg === 'check'} onOpenChange={(v) => setDlg(v ? 'check' : null)} />
      <QrDialog open={dlg === 'qr'} onOpenChange={(v) => setDlg(v ? 'qr' : null)} />
      <ActionPreviewDialog def={preview} onClose={() => setPreview(null)} />
    </AppShell>
  );
}
