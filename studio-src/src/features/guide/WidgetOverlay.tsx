/* 手机端互动组件：问答、留资表单、倒计时 */
import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ObjectClick } from '@/types/scene';

export interface WidgetState { kind: 'quiz' | 'form' | 'countdown'; w: ObjectClick['widget']; sceneId: string; objId: string; n: number }

export function WidgetOverlay({ st, onClose, onCountdownEnd }: { st: WidgetState; onClose: () => void; onCountdownEnd: () => void }) {
  const { kind, w } = st;
  const [picked, setPicked] = useState(-1);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const [left, setLeft] = useState(w.seconds);
  useEffect(() => {
    if (kind !== 'countdown') return;
    const t0 = Date.now();
    const id = window.setInterval(() => {
      const l = Math.max(0, w.seconds - Math.floor((Date.now() - t0) / 1000));
      setLeft(l);
      if (l <= 0) {
        window.clearInterval(id);
        setDone(true);
        onCountdownEnd();
      }
    }, 200);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.n]);

  if (kind === 'countdown') {
    return (
      <div className="pointer-events-none absolute top-[calc(76px+env(safe-area-inset-top))] left-1/2 z-[55] -translate-x-1/2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-ink/85 py-2 pr-2 pl-4 text-white shadow-float backdrop-blur">
          <span className="text-sm">{done ? w.done || '时间到！' : w.title || '倒计时'}</span>
          {!done ? <span className="min-w-10 rounded-full bg-white px-2.5 py-1 text-center font-mono text-base font-bold text-ink tabular-nums">{left}</span> : null}
          <button aria-label="关闭" onClick={onClose} className="grid size-8 place-items-center rounded-full bg-white/15"><X className="size-4" /></button>
        </div>
      </div>
    );
  }

  const correct = kind === 'quiz' && w.answer >= 0 && picked === w.answer;
  function submit() {
    if (kind === 'form') {
      try {
        const key = `form:${st.sceneId}`;
        const list = JSON.parse(localStorage.getItem(key) || '[]');
        list.push({ obj: st.objId, at: new Date().toISOString(), ...vals });
        localStorage.setItem(key, JSON.stringify(list.slice(-50)));
      } catch {
        /* ignore */
      }
    }
    setDone(true);
  }
  return (
    <div className="absolute inset-0 z-[60] flex items-end justify-center bg-ink/40 p-3 pb-[calc(12px+env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center" role="dialog" aria-label={w.title || '互动'}>
      <div className="w-full max-w-sm rounded-[26px] bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-start gap-2">
          <h3 className="flex-1 text-[17px] font-bold leading-snug">{w.title || (kind === 'quiz' ? '来答一题' : '留下你的信息')}</h3>
          <button aria-label="关闭" onClick={onClose} className="grid size-8 place-items-center rounded-full bg-muted"><X className="size-4" /></button>
        </div>
        {done ? (
          <div className="py-4 text-center">
            <div className={cn('mx-auto mb-3 grid size-12 place-items-center rounded-full', kind === 'quiz' && w.answer >= 0 && !correct ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600')}><Check className="size-6" /></div>
            <p className="text-sm text-slate-700">
              {kind === 'quiz' && w.answer >= 0 ? (correct ? w.done || '答对了！' : `正确答案是「${w.options[w.answer]}」`) : w.done || (kind === 'form' ? '提交成功，谢谢参与' : '感谢参与')}
            </p>
            <button onClick={onClose} className="mt-4 h-11 w-full rounded-full bg-primary text-sm font-semibold text-white">好的</button>
          </div>
        ) : kind === 'quiz' ? (
          <div className="space-y-2">
            {w.options.map((o, i) => (
              <button key={i} onClick={() => setPicked(i)} className={cn('flex h-12 w-full items-center rounded-2xl px-4 text-left text-sm ring-1 transition', picked === i ? 'bg-accent font-semibold text-primary ring-primary' : 'bg-white ring-border')}>{o}</button>
            ))}
            <button disabled={picked < 0} onClick={submit} className="mt-2 h-11 w-full rounded-full bg-primary text-sm font-semibold text-white disabled:opacity-40">提交</button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {(w.fields.length ? w.fields : ['姓名', '手机号']).map((f) => (
              <input key={f} placeholder={f} value={vals[f] || ''} onChange={(e) => setVals({ ...vals, [f]: e.target.value })} inputMode={/手机|电话|phone/i.test(f) ? 'tel' : undefined} className="h-12 w-full rounded-2xl border border-input px-4 text-sm outline-none focus:border-primary" />
            ))}
            <button disabled={!Object.values(vals).some((v) => v.trim())} onClick={submit} className="mt-2 h-11 w-full rounded-full bg-primary text-sm font-semibold text-white disabled:opacity-40">提交</button>
          </div>
        )}
      </div>
    </div>
  );
}
