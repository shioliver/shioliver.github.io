import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Activity, Bell, Box, KeyRound, Layers, Sparkles, LayoutGrid, LogOut, PlugZap, Smartphone } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth';
import { env } from '@/config/env';

const NAV = [
  { to: '/', label: '工作台', icon: LayoutGrid, end: true },
  { to: '/editor', label: '场景编辑', icon: Box, end: false },
  { to: '/guide', label: '手机导览', icon: Smartphone, end: true },
  { to: '/collections', label: '合集', icon: Layers, end: true },
  { to: '/gallery', label: '广场', icon: Sparkles, end: true },
  { to: '/stats', label: '数据', icon: Activity, end: true },
  { to: '/settings', label: '设置', icon: KeyRound, end: true },
  { to: '/integration', label: '接口联调', icon: PlugZap, end: true },
];

export function BrandLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-9 place-items-center rounded-2xl bg-primary text-white shadow-float">
        <svg viewBox="0 0 32 32" className="size-5"><path d="M9 21l7-11 7 11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><circle cx="16" cy="22" r="2.2" fill="currentColor" /></svg>
      </div>
      <div className="leading-tight">
        <div className="text-[17px] font-bold tracking-tight">AR Studio</div>
        <div className="text-[10.5px] text-muted-foreground">AR 创作工作台</div>
      </div>
    </div>
  );
}

export function AppShell({ children, actions, fullHeight = false }: { children: ReactNode; actions?: ReactNode; fullHeight?: boolean }) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const nav = useNavigate();
  return (
    <div className={cn('flex flex-col bg-background', fullHeight ? 'h-dvh overflow-hidden' : 'min-h-dvh')}>
      <header className="sticky top-0 z-30 flex h-[72px] shrink-0 items-center gap-4 bg-background/80 px-5 backdrop-blur">
        <BrandLogo />
        <div className="ml-auto flex items-center gap-2">
          {actions}
          {env.useMock ? (
            <span className="hidden rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-600 ring-1 ring-amber-200 lg:inline">演示数据</span>
          ) : null}
          <button className="relative grid size-10 place-items-center rounded-full bg-white shadow-soft" aria-label="通知">
            <Bell className="size-4" />
            <span className="absolute top-2 right-2.5 size-2 rounded-full bg-primary ring-2 ring-white" />
          </button>
          <div className="flex items-center gap-2 rounded-full bg-white py-1 pr-3 pl-1 shadow-soft">
            <div className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-xs font-bold text-white">
              {(user?.name || '管').slice(0, 1)}
            </div>
            <div className="hidden text-xs leading-tight lg:block">
              <div className="font-semibold">{user?.name || '创作者'}</div>
              <div className="text-muted-foreground">{user?.role === 'editor' ? '编辑' : '个人工作台'}</div>
            </div>
            {env.authRequired ? (
              <button className="ml-1 text-muted-foreground hover:text-foreground" aria-label="退出" onClick={() => { logout(); nav('/login'); }}>
                <LogOut className="size-4" />
              </button>
            ) : null}
          </div>
        </div>
      </header>
      <div className={cn('flex min-h-0 flex-1 gap-4 px-5 pb-5', fullHeight && 'overflow-hidden')}>
        <aside className="hidden w-[84px] shrink-0 flex-col gap-1 self-start rounded-3xl bg-white p-2 shadow-soft ring-1 ring-border sm:flex" aria-label="主导航">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-[12px] leading-tight font-medium transition',
                  isActive ? 'bg-primary text-white shadow-float' : 'text-slate-700 hover:bg-muted hover:text-foreground',
                )
              }
            >
              <n.icon className="size-5" />
              <span className="text-center whitespace-nowrap">{n.label}</span>
            </NavLink>
          ))}
        </aside>
        <main className={cn('min-w-0 flex-1 pb-20 sm:pb-0', fullHeight && 'min-h-0')}>{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-white/95 px-1 pt-1 pb-[calc(4px+env(safe-area-inset-bottom))] backdrop-blur sm:hidden" aria-label="主导航">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => cn('flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium', isActive ? 'text-primary' : 'text-slate-600')}
          >
            <n.icon className="size-5" />
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
