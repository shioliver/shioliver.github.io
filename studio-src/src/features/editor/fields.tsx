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
    <label className={cn('flex h-8 min-w-0 flex-1 items-center overflow-hidden rounded-lg border border-input bg-white transition focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10', className)}>
      {prefix ? (
        <span className="grid h-full w-5 shrink-0 place-items-center text-[10px] font-bold text-white" style={{ background: prefixColor }}>
          {prefix}
        </span>
      ) : null}
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={txt}
        className="h-full w-full min-w-0 bg-transparent px-1.5 text-xs tabular-nums outline-none"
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

const AXIS_COLORS = ['#ef5350', '#22b573', '#1f6bff'];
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
