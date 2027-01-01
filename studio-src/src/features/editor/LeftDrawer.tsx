/* 编辑器左侧抽屉：默认收起。鼠标移到屏幕左边缘自动弹出，离开后收起；iPad 等触屏点把手打开；可以固定 */
import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Layers, Pin, PinOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEditorStore } from '@/stores/editor';
import { LayersCard, LibraryCard, SceneCard } from './LeftColumn';

export function LeftDrawer({ onQr }: { onQr: () => void }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(() => localStorage.getItem('editor-left-pinned') === '1');
  const timer = useRef(0);
  const dragging = useRef(false);
  const show = open || pinned;
  const count = useEditorStore((s) => s.scene?.objects.length ?? 0);
  useEffect(() => localStorage.setItem('editor-left-pinned', pinned ? '1' : '0'), [pinned]);
  useEffect(() => {
    const onDragStart = () => { dragging.current = true; };
    const onDragEnd = () => { dragging.current = false; };
    window.addEventListener('dragstart', onDragStart);
    window.addEventListener('dragend', onDragEnd);
    window.addEventListener('drop', onDragEnd);
    return () => {
      window.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('dragend', onDragEnd);
      window.removeEventListener('drop', onDragEnd);
    };
  }, []);
  const enter = () => { window.clearTimeout(timer.current); setOpen(true); };
  const leave = () => {
    window.clearTimeout(timer.current);
    // 从素材库往画面拖素材时先把抽屉收起，让出画面
    timer.current = window.setTimeout(() => setOpen(false), dragging.current ? 0 : 350);
  };

  return (
    <>
      {/* 左边缘感应区 */}
      <div className="absolute top-0 bottom-0 left-0 z-20 w-3" onMouseEnter={enter} aria-hidden />
      {/* 收起时的把手（触屏点这里） */}
      <button
        aria-label="打开场景、素材和图层"
        onClick={() => setOpen(true)}
        onMouseEnter={enter}
        className={cn('glass absolute top-1/2 left-3 z-20 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-2xl px-1.5 py-3 text-[11px] text-slate-600 shadow-soft ring-1 ring-white transition', show ? 'pointer-events-none opacity-0' : 'opacity-100 hover:text-foreground')}
      >
        <Layers className="size-[18px] stroke-[1.75]" />
        <span className="[writing-mode:vertical-rl]">素材 · 图层</span>
        <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-white">{count}</span>
        <ChevronRight className="size-4" />
      </button>
      {/* 抽屉本体：一直挂着（拖拽素材时不会中断），靠位移显示和隐藏 */}
      <div
        onMouseEnter={enter}
        onMouseLeave={() => { if (!pinned) leave(); }}
        className={cn(
          'absolute top-5 bottom-5 left-5 z-30 flex w-[296px] flex-col gap-4 transition duration-300 ease-out',
          show ? 'translate-x-0 opacity-100' : 'pointer-events-none -translate-x-[330px] opacity-0',
        )}
        aria-hidden={!show}
      >
        <div className="glass flex shrink-0 items-center gap-2 rounded-2xl px-3 py-2 shadow-soft ring-1 ring-white">
          <span className="flex-1 text-xs font-semibold text-slate-700">场景与素材</span>
          <button
            aria-label={pinned ? '取消固定' : '固定在屏幕上'}
            title={pinned ? '取消固定（鼠标离开后自动收起）' : '固定在屏幕上'}
            aria-pressed={pinned}
            onClick={() => setPinned((v) => !v)}
            className={cn('grid size-7 place-items-center rounded-lg transition', pinned ? 'bg-primary text-white' : 'text-slate-500 hover:bg-white')}
          >
            {pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
          </button>
          {!pinned ? (
            <button aria-label="收起" onClick={() => setOpen(false)} className="grid size-7 place-items-center rounded-lg text-slate-500 hover:bg-white">
              <ChevronRight className="size-4 rotate-180" />
            </button>
          ) : null}
        </div>
        <SceneCard onQr={onQr} />
        <LibraryCard />
        <LayersCard />
      </div>
    </>
  );
}
