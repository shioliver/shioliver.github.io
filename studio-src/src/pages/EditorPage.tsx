import { useEffect, useRef, useState, type RefObject } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Axis3d, Check, History, Copy, Focus, Globe, Grid3x3, Image as ImageIcon, Languages, Loader2, Magnet, Move3d, Play, Redo2, RotateCcw, Rotate3d, Scale3d, Send, ShieldCheck, Smartphone, Square, Trash2, Undo2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageError, PageLoader } from '@/components/PageLoader';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { useSaveScene, useScene } from '@/hooks/api';
import { useEditorStore, type TransformTool } from '@/stores/editor';
import { Viewport, type ViewportHandle } from '@/features/editor/Viewport';
import { LeftDrawer } from '@/features/editor/LeftDrawer';
import { RightPanel } from '@/features/editor/RightPanel';
import { AddToolbar } from '@/features/editor/AddToolbar';
import { Dock, DockSep, IconBtn } from '@/features/editor/controls';
import { SelectionBar } from '@/features/editor/SelectionBar';
import { groupSelected, setFlag } from '@/features/editor/arrange';
import { HistoryButton } from '@/features/editor/HistoryPanel';
import { VersionsDialog } from '@/features/editor/VersionsDialog';
import { ActionPreviewDialog, CheckDialog, PublishDialog, QrDialog } from '@/features/editor/dialogs';
import { LANG_NAMES } from '@/features/scene/constants';
import { type LangKey, type SceneObject } from '@/types/scene';
import { sceneLangs } from '@/features/scene/normalize';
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
      else if (mod && k === 'd') { e.preventDefault(); st.duplicateSelected(); }
      else if (mod && k === 'g') { e.preventDefault(); groupSelected(); }
      else if (mod && k === 'l') { e.preventDefault(); if (st.selectedIds.length) setFlag(st.selectedIds, 'locked', true); }
      else if (mod && k === 'a') { e.preventDefault(); st.setSelection((st.scene?.objects || []).filter((o) => !o.locked && !o.hidden).map((o) => o.id)); }
      else if (mod) return;
      else if (k === 'w') st.set({ tool: 'translate' });
      else if (k === 'e') st.set({ tool: 'rotate' });
      else if (k === 'r') st.set({ tool: 'scale' });
      else if (k === 'f') vp.current?.focusSelected();
      else if ((k === 'delete' || k === 'backspace') && st.selectedIds.length) st.removeSelected();
      else if (k === 'escape') st.select(null);
      else if (k === ' ') { e.preventDefault(); st.set({ playing: !st.playing }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [vp]);
}

export default function EditorPage() {
  const { sceneId = '' } = useParams();
  const q = useScene(sceneId);
  const scene = useEditorStore((s) => s.scene);
  const tool = useEditorStore((s) => s.tool);
  const playing = useEditorStore((s) => s.playing);
  const showGrid = useEditorStore((s) => s.showGrid);
  const showPoster = useEditorStore((s) => s.showPoster);
  const snap = useEditorStore((s) => s.snap);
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
  const [preview, setPreview] = useState<SceneObject | null>(null);
  const [dlg, setDlg] = useState<'publish' | 'check' | 'qr' | 'versions' | null>(null);
  const navTo = useNavigate();

  useEffect(() => {
    if (q.data && useEditorStore.getState().scene?.id !== q.data.id) useEditorStore.getState().load(q.data);
  }, [q.data]);

  const ready = !!scene && scene.id === sceneId;
  const st = useEditorStore.getState;
  const saveText = saving ? '保存中…' : dirty ? '有未保存修改' : savedAt ? `已保存 ${new Date(savedAt).toTimeString().slice(0, 5)}` : '';

  const title = ready ? (
    <div className="flex min-w-0 items-center gap-2">
      <span className="h-6 w-px bg-border" />
      <input
        aria-label="作品名称"
        title="点击修改作品名称"
        value={scene.settings.name}
        onChange={(ev) => st().patchSettings({ name: ev.target.value })}
        onBlur={(ev) => { if (!ev.target.value.trim()) st().patchSettings({ name: '未命名作品' }); }}
        onKeyDown={(ev) => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); }}
        className="h-9 w-[min(18rem,28vw)] min-w-0 truncate rounded-xl bg-transparent px-2 text-[15px] font-semibold outline-none transition hover:bg-white focus:bg-white focus:ring-2 focus:ring-primary/30"
      />
      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', scene.publishedVersion ? 'bg-emerald-50 text-emerald-600' : 'bg-muted text-muted-foreground')}>
        {scene.publishedVersion ? `已发布 v${scene.publishedVersion}` : '草稿'}
      </span>
    </div>
  ) : null;

  const actions = ready ? (
    <div className="flex items-center gap-2">
      <span className="hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
        {saving ? <Loader2 className="size-3.5 animate-spin" /> : dirty ? <span className="size-2 rounded-full bg-amber-400" /> : <Check className="size-3.5 text-emerald-500" />}
        {saveText}
      </span>
      <Tip label="版本历史"><Button variant="ghost" size="icon" aria-label="版本历史" onClick={() => setDlg('versions')}><History /></Button></Tip>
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

  const TOOLS: [TransformTool, string, string, React.ReactNode][] = [
    ['translate', '移动', 'W', <Move3d key="m" />],
    ['rotate', '旋转', 'E', <Rotate3d key="r" />],
    ['scale', '缩放', 'R', <Scale3d key="s" />],
  ];
  return (
    <AppShell fullHeight title={title} actions={actions}>
      <div className="bg-dots relative h-full min-h-[560px] overflow-hidden rounded-[32px] bg-[#f3f6fb] ring-1 ring-white shadow-soft">
        <Viewport ref={vp} onAction={(d) => setPreview(d)} />

        {/* 左侧抽屉：素材库 + 图层，默认收起，鼠标靠近左边缘或点把手弹出 */}
        <LeftDrawer />

        {/* 画面顶部：添加素材 */}
        <div className="absolute top-5 right-[396px] left-[68px] z-10 flex">
          <AddToolbar />
        </div>

        {/* 画面右侧：唯一的工具条（编辑 / 视图 / 显示） */}
        <div className="absolute top-1/2 right-[396px] -translate-y-1/2">
          <Dock vertical>
            <IconBtn side="left" label="撤销" shortcut="Ctrl+Z" onClick={() => st().undo()} disabled={!canUndo}><Undo2 /></IconBtn>
            <IconBtn side="left" label="重做" shortcut="Ctrl+Y" onClick={() => st().redo()} disabled={!canRedo}><Redo2 /></IconBtn>
            <HistoryButton />
            <DockSep vertical />
            {TOOLS.map(([k, label, key, icon]) => (
              <IconBtn key={k} side="left" label={label} shortcut={key} active={tool === k} onClick={() => st().set({ tool: k })}>{icon}</IconBtn>
            ))}
            <IconBtn side="left" label={space === 'world' ? '坐标轴：按海报方向（点击切换为物体方向）' : '坐标轴：按物体方向（点击切换为海报方向）'} active={space === 'local'} onClick={() => st().set({ space: space === 'world' ? 'local' : 'world' })}>
              {space === 'world' ? <Globe /> : <Axis3d />}
            </IconBtn>
            <DockSep vertical />
            <IconBtn side="left" label="复位视角（鼠标左键拖动旋转，滚轮缩放）" onClick={() => vp.current?.setView('persp')}><RotateCcw /></IconBtn>
            <IconBtn side="left" label="聚焦选中" shortcut="F" onClick={() => vp.current?.focusSelected()} disabled={!selectedId}><Focus /></IconBtn>
            <DockSep vertical />
            <IconBtn side="left" label="网格" active={showGrid} onClick={() => st().set({ showGrid: !showGrid })}><Grid3x3 /></IconBtn>
            <IconBtn side="left" label="显示识别图" active={showPoster} onClick={() => st().set({ showPoster: !showPoster })}><ImageIcon /></IconBtn>
            <IconBtn side="left" label={snap ? '吸附：开（移动 0.5%、旋转 15°，靠近中心线自动对齐）' : '吸附：关'} active={snap} onClick={() => st().set({ snap: !snap })}><Magnet /></IconBtn>
          </Dock>
        </div>

        {/* 右侧：属性面板 */}
        <div className="absolute top-5 right-5 bottom-5 w-[356px]">
          <RightPanel onPreview={(d) => setPreview(d)} />
        </div>

        {/* 底部：播放预览 */}
        <div className="pointer-events-none absolute right-[396px] bottom-[84px] left-[68px] flex justify-center">
          <SelectionBar />
        </div>
        <div className="pointer-events-none absolute right-[396px] bottom-5 left-[68px] flex justify-center">
          <div className="glass pointer-events-auto flex items-center gap-2 rounded-full p-1.5 pr-4 shadow-soft ring-1 ring-white">
            <Button onClick={() => st().set({ playing: !playing })} variant={playing ? 'dark' : 'default'}>
              {playing ? <Square /> : <Play />}
              {playing ? '停止' : '播放预览'}
            </Button>
            <span className="text-xs text-muted-foreground">{playing ? '播放中：可以直接点击物体测试交互' : '模拟手机扫到海报后的效果（空格键）'}</span>
            <span className="mx-1 h-5 w-px bg-border" />
            <label className="flex h-8 items-center gap-1 rounded-lg px-1.5 text-xs text-slate-600" title="预览语言">
              <Languages className="size-4 stroke-[1.75]" />
              <select value={lang} aria-label="预览语言" onChange={(ev) => st().set({ lang: ev.target.value as LangKey })} className="bg-transparent outline-none">
                {sceneLangs(scene).map((k) => <option key={k} value={k}>{LANG_NAMES[k]}</option>)}
              </select>
            </label>
            {selectedId && !playing ? (
              <>
                <span className="mx-1 h-5 w-px bg-border" />
                <Tip label="复制 Ctrl+D"><Button variant="ghost" size="iconSm" aria-label="复制" onClick={() => st().duplicateSelected()}><Copy /></Button></Tip>
                <Tip label="删除 Delete"><Button variant="ghost" size="iconSm" aria-label="删除" onClick={() => st().removeSelected()}><Trash2 /></Button></Tip>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <PublishDialog open={dlg === 'publish'} onOpenChange={(v) => setDlg(v ? 'publish' : null)} />
      <CheckDialog open={dlg === 'check'} onOpenChange={(v) => setDlg(v ? 'check' : null)} />
      <VersionsDialog open={dlg === 'versions'} onOpenChange={(v) => setDlg(v ? 'versions' : null)} />
      <QrDialog open={dlg === 'qr'} onOpenChange={(v) => setDlg(v ? 'qr' : null)} />
      <ActionPreviewDialog def={preview} onClose={() => setPreview(null)} />
    </AppShell>
  );
}
