import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import type { Vec3 } from '@/types/scene';

export function Section({ title, extra, children, className }: { title: ReactNode; extra?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-2.5 py-3', className)}>
      <div className="flex items-center justify-between">
        <h4 className="text-[11px] font-semibold tracking-wider text-slate-400">{title}</h4>
        {extra}
      </div>
      {children}
    </section>
  );
}

export function Row({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span className="w-16 shrink-0 text-xs text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
    </div>
  );
}

interface NumberInputProps {
  value: number;
  onChange: (v: number) => void;
  onCommit?: () => void;
  step?: number;
  min?: number;
  max?: number;
  prefix?: string;
  prefixColor?: string;
  className?: string;
}
/** 输入时实时预览，失焦/回车时记入撤销历史 */
export function NumberInput({ value, onChange, onCommit, step = 0.01, min, max, prefix, prefixColor = '#94a3b8', className }: NumberInputProps) {
  const [txt, setTxt] = useState(String(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setTxt(String(value));
  }, [value]);
  return (
    <label className={cn('flex h-9 min-w-0 flex-1 items-center overflow-hidden rounded-lg border border-input bg-white transition focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10', className)}>
      {prefix ? (
        <span className="grid h-full w-6 shrink-0 place-items-center border-r border-input bg-slate-50 text-[10.5px] font-bold" style={{ color: prefixColor }}>
          {prefix}
        </span>
      ) : null}
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={txt}
        className="h-full w-full min-w-0 bg-transparent px-2 text-xs tabular-nums outline-none"
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          setTxt(String(value));
          onCommit?.();
        }}
        onChange={(e) => {
          setTxt(e.target.value);
          const v = parseFloat(e.target.value);
          if (Number.isFinite(v)) onChange(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}

const AXIS_COLORS = ['#e5484d', '#30a46c', '#3e63dd'];
export function Vec3Input({ value, onChange, onCommit, step = 0.01 }: { value: Vec3; onChange: (i: number, v: number) => void; onCommit: () => void; step?: number }) {
  return (
    <div className="flex min-w-0 flex-1 gap-1.5">
      {[0, 1, 2].map((i) => (
        <NumberInput key={i} prefix={'XYZ'[i]} prefixColor={AXIS_COLORS[i]} value={value[i]} step={step} onChange={(v) => onChange(i, v)} onCommit={onCommit} />
      ))}
    </div>
  );
}

export function SwitchRow({ label, hint, checked, onChange }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted/60 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium">{label}</div>
        {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** 变换属性行：标题 + 单位 + 重置，下面是 X / Y / Z 三个输入框 */
export function TransformRow({ title, unit, extra, onReset, children }: { title: string; unit?: string; extra?: ReactNode; onReset?: () => void; children: ReactNode }) {
  return (
    <div className="space-y-1.5 py-2">
      <div className="flex h-6 items-center gap-2">
        <span className="text-xs font-semibold text-slate-700">{title}</span>
        {unit ? <span className="text-[11px] text-slate-400">{unit}</span> : null}
        <div className="ml-auto flex items-center gap-1">
          {extra}
          {onReset ? (
            <button aria-label={`重置${title}`} title={`重置${title}`} onClick={onReset} className="grid size-6 place-items-center rounded-md text-slate-400 transition hover:bg-muted hover:text-foreground">
              <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
            </button>
          ) : null}
        </div>
      </div>
      {children}
    </div>
  );
}
