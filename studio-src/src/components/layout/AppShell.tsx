import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Bell, Box, KeyRound, LayoutGrid, LogOut, PlugZap, Smartphone } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tip } from '@/components/ui/tooltip';
import { useAuthStore } from '@/stores/auth';
import { env } from '@/config/env';

const NAV = [
  { to: '/', label: '工作台', icon: LayoutGrid, end: true },
  { to: '/editor', label: '场景编辑', icon: Box, end: false },
  { to: '/guide', label: '手机导览', icon: Smartphone, end: true },
  { to: '/settings', label: '模型接口', icon: KeyRound, end: true },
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
        <nav className="mx-auto hidden items-center gap-1 rounded-full bg-white/80 p-1 shadow-soft ring-1 ring-white md:flex">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                cn('flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium transition', isActive ? 'bg-ink text-white shadow' : 'text-slate-600 hover:bg-muted')
              }
            >
              <n.icon className="size-4" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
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
        <aside className="hidden w-14 shrink-0 flex-col items-center gap-2 rounded-full bg-white/70 py-3 shadow-soft ring-1 ring-white sm:flex sm:self-start">
          {NAV.map((n) => (
            <Tip key={n.to} label={n.label} side="right">
              <NavLink
                to={n.to}
                end={n.end}
                className={({ isActive }) => cn('grid size-10 place-items-center rounded-full transition', isActive ? 'bg-primary text-white shadow-float' : 'text-slate-500 hover:bg-muted')}
              >
                <n.icon className="size-[18px]" />
              </NavLink>
            </Tip>
          ))}
        </aside>
        <main className={cn('min-w-0 flex-1', fullHeight && 'min-h-0')}>{children}</main>
      </div>
    </div>
  );
}
