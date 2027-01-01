import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Bell, Box, Layers, LayoutGrid, Settings, Smartphone } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui';
import { ProfileMenu } from './ProfileMenu';
import { syncNow, useSyncStatus, useSyncStore } from '@/lib/sync';
import { CloudCheck, CloudOff, RefreshCw } from 'lucide-react';

const NAV_DEF = [
  { to: '/', zh: '工作台', en: 'Home', icon: LayoutGrid, end: true },
  { to: '/editor', zh: '场景编辑', en: 'Editor', icon: Box, end: false },
  { to: '/guide', zh: '手机导览', en: 'Preview', icon: Smartphone, end: true },
  { to: '/collections', zh: '合集', en: 'Sets', icon: Layers, end: true },
  { to: '/settings', zh: '设置', en: 'Settings', icon: Settings, end: true },
];

export function BrandLogo() {
  const nav = useNavigate();
  const en = useUiStore((s) => s.lang) === 'en';
  return (
    <button onClick={() => nav('/')} aria-label={en ? 'Back to home' : '返回首页'} title={en ? 'Back to home' : '返回首页'} className="flex items-center gap-2.5 rounded-2xl text-left transition hover:opacity-85">
      <div className="grid size-9 place-items-center rounded-2xl bg-primary text-white shadow-float">
        <svg viewBox="0 0 32 32" className="size-5"><path d="M9 21l7-11 7 11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><circle cx="16" cy="22" r="2.2" fill="currentColor" /></svg>
      </div>
      <div className="leading-tight">
        <div className="text-[17px] font-bold tracking-tight">AR Studio</div>
        <div className="text-[10.5px] text-muted-foreground">{en ? 'AR creation studio' : 'AR 创作工作台'}</div>
      </div>
    </button>
  );
}

export function AppShell({ children, actions, title, fullHeight = false }: { children: ReactNode; actions?: ReactNode; title?: ReactNode; fullHeight?: boolean }) {
  const lang = useUiStore((s) => s.lang);
  const NAV = NAV_DEF.map((n) => ({ ...n, label: lang === 'en' ? n.en : n.zh }));
  return (
    <div className={cn('flex flex-col bg-background', fullHeight ? 'h-dvh overflow-hidden' : 'min-h-dvh')}>
      <header className="sticky top-0 z-30 flex h-[72px] shrink-0 items-center gap-4 bg-background/80 px-5 backdrop-blur">
        <BrandLogo />
        {title}
        <div className="ml-auto flex items-center gap-2">
          {actions}
          <SyncBadge />
          <button className="relative grid size-10 place-items-center rounded-full bg-white shadow-soft" aria-label="通知">
            <Bell className="size-4" />
            <span className="absolute top-2 right-2.5 size-2 rounded-full bg-primary ring-2 ring-white" />
          </button>
          <ProfileMenu />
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

function SyncBadge() {
  const enabled = useSyncStore((s) => s.enabled);
  const st = useSyncStatus();
  const nav = useNavigate();
  if (!enabled) return null;
  const Icon = st.state === 'syncing' ? RefreshCw : st.state === 'error' ? CloudOff : CloudCheck;
  return (
    <button
      onClick={() => (st.state === 'error' ? nav('/settings?tab=sync') : syncNow('manual').catch(() => undefined))}
      title={st.state === 'error' ? `同步失败：${st.text}（点击查看）` : st.text || '点击立即同步'}
      aria-label="项目同步"
      className={cn('grid size-10 place-items-center rounded-full bg-white shadow-soft', st.state === 'error' ? 'text-red-500' : 'text-slate-500')}
    >
      <Icon className={cn('size-4', st.state === 'syncing' && 'animate-spin')} />
    </button>
  );
}
