/* 历史记录：看到每一步改了什么，点一下回到那一步（之后可以重做回来） */
import { useState } from 'react';
import { History } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEditorStore } from '@/stores/editor';
import { IconBtn } from './controls';

const hm = (t: number) => new Date(t).toTimeString().slice(0, 5);

export function HistoryButton() {
  const [open, setOpen] = useState(false);
  const past = useEditorStore((s) => s.pastMeta);
  const future = useEditorStore((s) => s.futureMeta);
  const st = useEditorStore.getState;
  return (
    <div className="relative">
      <IconBtn side="left" label="历史记录" active={open} onClick={() => setOpen((v) => !v)} disabled={!past.length && !future.length}><History /></IconBtn>
      {open ? (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute top-0 right-12 z-40 w-64 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-border" role="dialog" aria-label="历史记录">
            <div className="px-2 pt-1 pb-2 text-xs font-semibold text-slate-700">历史记录 <span className="font-normal text-muted-foreground">（本次打开期间）</span></div>
            <div className="scrollbar-thin max-h-[50vh] space-y-0.5 overflow-y-auto">
              {[...future].reverse().map((m, i) => (
                <button key={'f' + i} onClick={() => { for (let k = 0; k <= future.length - 1 - i; k++) st().redo(); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-400 hover:bg-muted">
                  <span className="w-9 shrink-0 tabular-nums">{hm(m.at)}</span><span className="truncate line-through decoration-slate-300">{m.label}</span>
                </button>
              ))}
              <div className="flex items-center gap-2 rounded-lg bg-accent px-2 py-1.5 text-xs font-semibold text-accent-foreground">
                <span className="w-9 shrink-0">现在</span><span className="truncate">{past.length ? past[past.length - 1].label : '打开时的状态'}</span>
              </div>
              {[...past].reverse().slice(1).map((m, i) => (
                <button key={'p' + i} onClick={() => st().jumpHistory(i + 1)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-600 hover:bg-muted">
                  <span className="w-9 shrink-0 tabular-nums text-muted-foreground">{hm(m.at)}</span><span className="truncate">{m.label}</span>
                </button>
              ))}
              {past.length ? (
                <button onClick={() => st().jumpHistory(past.length)} className={cn('flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-600 hover:bg-muted')}>
                  <span className="w-9 shrink-0 text-muted-foreground">开始</span><span className="truncate">打开时的状态</span>
                </button>
              ) : null}
            </div>
            <p className="px-2 pt-2 text-[10.5px] text-muted-foreground">点某一步回到那时；灰色的是撤销掉的步骤，可以点回来。</p>
          </div>
        </>
      ) : null}
    </div>
  );
}
