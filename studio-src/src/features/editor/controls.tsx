/* 编辑器画面上的统一控件：同一种尺寸（36px）、圆角、选中态（主色实底），保证视觉一致 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Tip } from '@/components/ui/tooltip';

/** 浮在画面上的工具条容器（横排或竖排） */
export function Dock({ children, vertical = false, className }: { children: ReactNode; vertical?: boolean; className?: string }) {
  return (
    <div className={cn('glass flex items-center gap-0.5 rounded-2xl p-1 shadow-soft ring-1 ring-white', vertical && 'flex-col', className)}>
      {children}
    </div>
  );
}

/** 工具条里的分隔线 */
export function DockSep({ vertical = false }: { vertical?: boolean }) {
  return <span className={cn('shrink-0 bg-slate-200', vertical ? 'my-1 h-px w-6' : 'mx-1 h-6 w-px')} />;
}

/** 图标按钮：选中 = 主色实底白字；未选中 = 灰色，悬停变白底 */
export function IconBtn({ label, shortcut, active, disabled, onClick, children, side = 'top' }: {
  label: string; shortcut?: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode; side?: 'top' | 'left' | 'right' | 'bottom';
}) {
  return (
    <Tip label={shortcut ? <span>{label}<span className="ml-2 rounded bg-white/15 px-1 font-mono text-[10px]">{shortcut}</span></span> : label} side={side}>
      <button
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-xl transition [&_svg]:size-[18px] [&_svg]:stroke-[1.75]',
          active ? 'bg-primary text-white shadow-float' : 'text-slate-600 hover:bg-white hover:text-foreground',
          'disabled:pointer-events-none disabled:opacity-35',
        )}
      >
        {children}
      </button>
    </Tip>
  );
}

/** 分段选择（视角等） */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center gap-0.5" role="radiogroup">
      {options.map(([k, label]) => (
        <button
          key={k}
          role="radio"
          aria-checked={value === k}
          onClick={() => onChange(k)}
          className={cn('h-9 rounded-xl px-3 text-xs font-medium transition', value === k ? 'bg-primary text-white shadow-float' : 'text-slate-600 hover:bg-white hover:text-foreground')}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
