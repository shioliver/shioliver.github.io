/* 右上角个人信息：头像 → 面板（绑定手机 / 邮箱、界面语言、设置、退出）。绑定功能后续接后端 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ChevronRight, Languages, LogOut, Mail, Settings, Smartphone, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth';
import { useTr, useUiStore } from '@/stores/ui';
import { env } from '@/config/env';

export function ProfileMenu() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { lang, setLang } = useUiStore();
  const tr = useTr();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const name = user?.name || tr('创作者', 'Creator');
  const soon = () => toast(tr('绑定功能即将上线', 'Binding is coming soon'));
  const rows = [
    { icon: Smartphone, label: tr('手机号', 'Phone'), value: tr('未绑定', 'Not linked') },
    { icon: Mail, label: tr('邮箱', 'Email'), value: tr('未绑定', 'Not linked') },
  ];
  return (
    <div className="relative">
      <button
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn('flex items-center gap-2 rounded-full bg-white py-1 pr-3 pl-1 shadow-soft transition hover:ring-1 hover:ring-primary/40', open && 'ring-1 ring-primary')}
      >
        <div className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-xs font-bold text-white">{name.slice(0, 1)}</div>
        <div className="hidden text-left text-xs leading-tight lg:block">
          <div className="font-semibold">{name}</div>
          <div className="text-muted-foreground">{tr('个人中心', 'My account')}</div>
        </div>
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div role="dialog" aria-label={tr('个人信息', 'Profile')} className="absolute top-12 right-0 z-50 w-[300px] rounded-3xl bg-white p-4 shadow-2xl ring-1 ring-border">
            <div className="flex items-center gap-3">
              <div className="grid size-12 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-lg font-bold text-white">{name.slice(0, 1)}</div>
              <div className="min-w-0">
                <div className="truncate font-semibold">{name}</div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground"><UserRound className="size-3" />{tr('个人工作台', 'Personal workspace')}</div>
              </div>
            </div>
            <div className="mt-4 divide-y rounded-2xl bg-muted/50">
              {rows.map((r) => (
                <button key={r.label} onClick={soon} className="flex w-full items-center gap-3 px-3 py-3 text-left text-sm">
                  <r.icon className="size-4 text-slate-500" />
                  <span className="flex-1">{r.label}</span>
                  <span className="text-xs text-muted-foreground">{r.value}</span>
                  <span className="text-xs font-semibold text-primary">{tr('绑定', 'Link')}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 rounded-2xl bg-muted/50 p-3">
              <div className="mb-2 flex items-center gap-2 text-sm"><Languages className="size-4 text-slate-500" />{tr('界面语言', 'Language')}</div>
              <div className="flex gap-1 rounded-full bg-white p-1 ring-1 ring-border">
                {([['zh', '中文'], ['en', 'English']] as const).map(([k, v]) => (
                  <button key={k} onClick={() => setLang(k)} aria-pressed={lang === k} className={cn('h-8 flex-1 rounded-full text-sm font-medium transition', lang === k ? 'bg-primary text-white' : 'text-slate-600')}>{v}</button>
                ))}
              </div>
              {lang === 'en' ? <p className="mt-2 text-[11px] text-muted-foreground">English UI is in progress: navigation and this panel are translated first.</p> : null}
            </div>
            <div className="mt-3 space-y-1">
              <button onClick={() => { setOpen(false); nav('/settings'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-muted">
                <Settings className="size-4 text-slate-500" /><span className="flex-1 text-left">{tr('设置', 'Settings')}</span><ChevronRight className="size-4 text-slate-400" />
              </button>
              {env.authRequired ? (
                <button onClick={() => { logout(); nav('/login'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-red-600 hover:bg-red-50">
                  <LogOut className="size-4" /><span className="flex-1 text-left">{tr('退出登录', 'Sign out')}</span>
                </button>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
