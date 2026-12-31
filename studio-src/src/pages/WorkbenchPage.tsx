/* 工作台：页面主体只有一个创作输入框，下面是模板和做过的项目 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, Image as ImageIcon, Loader2, MoreHorizontal, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageError } from '@/components/PageLoader';
import { api } from '@/api';
import { qk, useScenes } from '@/hooks/api';
import { errMsg, fmtTime } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { Composer } from '@/features/workbench/Composer';
import { loadTemplateScene, TEMPLATES } from '@/features/templates/templates';

/** 模板卡片对应的作品：第一次点击时从模板创建，之后直接打开这份 */
const tplKey = (id: string) => `tpl-scene:${id}`;

export default function WorkbenchPage() {
  const scenes = useScenes();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [busy, setBusy] = useState('');
  const [menu, setMenu] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: qk.scenes });
  const all = [...(scenes.data ?? [])].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const tplOwned = new Set(TEMPLATES.map((t) => localStorage.getItem(tplKey(t.id)) || ''));
  const templates = TEMPLATES.filter((t) => t.id !== 'blank');

  async function openTemplate(id: string, title: string) {
    const existing = localStorage.getItem(tplKey(id));
    if (existing && all.some((w) => w.id === existing)) return nav(`/editor/${existing}`);
    setBusy('tpl:' + id);
    try {
      const scene = await loadTemplateScene(id);
      const created = await api.createScene({ name: title, scene });
      localStorage.setItem(tplKey(id), created.id);
      refresh();
      nav(`/editor/${created.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  }
  async function duplicate(id: string) {
    setMenu('');
    try {
      const s = await api.getScene(id);
      await api.createScene({ name: `${s.settings.name} 副本`, scene: s });
      refresh();
      toast.success('已复制');
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  async function remove(id: string) {
    setMenu('');
    try {
      const s = await api.getScene(id);
      await api.deleteScene(id);
      refresh();
      toast(`已删除「${s.settings.name}」`, {
        action: { label: '撤销', onClick: async () => { await api.createScene({ name: s.settings.name, scene: s }); refresh(); } },
      });
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  const Thumb = ({ src }: { src?: string }) => (
    <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-muted ring-1 ring-border">
      {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" /> : <div className="grid h-full place-items-center"><ImageIcon className="size-7 text-slate-300" /></div>}
    </div>
  );

  return (
    <AppShell>
      <div className="mx-auto flex max-w-6xl flex-col items-center pb-12">
        <div className="flex w-full max-w-3xl flex-col items-center pt-[10vh] pb-14">
          <Composer />
        </div>

        <section className="w-full">
          <h2 className="mb-4 text-base font-semibold text-slate-700">模板与项目</h2>
          {scenes.isError ? <PageError error={scenes.error} onRetry={() => scenes.refetch()} /> : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">
              {templates.map((t) => (
                <button key={t.id} onClick={() => openTemplate(t.id, t.title)} disabled={!!busy} className="group text-left">
                  <div className="relative">
                    <Thumb src={t.cover} />
                    <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-white">模板</span>
                    {busy === 'tpl:' + t.id ? <div className="absolute inset-0 grid place-items-center rounded-2xl bg-white/60"><Loader2 className="size-6 animate-spin text-primary" /></div> : null}
                  </div>
                  <div className="mt-2 truncate text-sm font-semibold">{t.title}</div>
                  <div className="truncate text-xs text-muted-foreground">{t.tags.join(' · ')}</div>
                </button>
              ))}
              {all.filter((w) => !tplOwned.has(w.id)).map((w) => (
                <div key={w.id} className="group relative">
                  <button onClick={() => nav(`/editor/${w.id}`)} className="block w-full text-left" aria-label={`打开 ${w.name}`}>
                    <div className="relative">
                      <Thumb src={w.thumbnail} />
                      {w.publishedVersion ? <span className="absolute top-2 left-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-semibold text-white">已发布</span> : null}
                    </div>
                    <div className="mt-2 truncate pr-8 text-sm font-semibold">{w.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{fmtTime(w.updatedAt)}</div>
                  </button>
                  <button
                    aria-label="更多操作"
                    onClick={() => setMenu(menu === w.id ? '' : w.id)}
                    className={cn('absolute right-0 bottom-5 grid size-8 place-items-center rounded-full text-slate-500 transition hover:bg-muted', menu === w.id ? 'bg-muted' : 'opacity-70 group-hover:opacity-100')}
                  >
                    <MoreHorizontal className="size-4" />
                  </button>
                  {menu === w.id ? (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setMenu('')} />
                      <div className="absolute right-0 bottom-14 z-20 w-32 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-border">
                        <button onClick={() => duplicate(w.id)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-muted"><Copy className="size-4" />复制</button>
                        <button onClick={() => remove(w.id)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-red-50"><Trash2 className="size-4" />删除</button>
                      </div>
                    </>
                  ) : null}
                </div>
              ))}
              {scenes.isLoading ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />读取中</div> : null}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
