/* 工作台：页面主体只有一个创作输入框，下面是模板和做过的项目 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Image as ImageIcon, Loader2, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageError } from '@/components/PageLoader';
import { api } from '@/api';
import { qk, useScenes } from '@/hooks/api';
import { errMsg, fmtTime } from '@/lib/utils';
import { Composer } from '@/features/workbench/Composer';
import { loadTemplateScene, TEMPLATES } from '@/features/templates/templates';

/** 模板卡片对应的作品：第一次点击时从模板创建，之后直接打开这份 */
const tplKey = (id: string) => `tpl-scene:${id}`;

export default function WorkbenchPage() {
  const scenes = useScenes();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [busy, setBusy] = useState('');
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
  async function createBlank() {
    setBusy('blank');
    try {
      const scene = await loadTemplateScene('blank');
      const created = await api.createScene({ name: '未命名场景', scene });
      refresh();
      nav(`/editor/${created.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  }
  async function remove(id: string) {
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
              <button onClick={createBlank} disabled={!!busy} className="group text-left" aria-label="新增场景">
                <div className="grid aspect-[4/3] place-items-center rounded-2xl border-2 border-dashed border-slate-300 bg-white/60 text-slate-400 transition group-hover:border-primary group-hover:text-primary">
                  {busy === 'blank' ? <Loader2 className="size-7 animate-spin" /> : <Plus className="size-8 stroke-[1.5]" />}
                </div>
                <div className="mt-2 truncate text-sm font-semibold">新增场景</div>
                <div className="truncate text-xs text-muted-foreground">从空白场景开始</div>
              </button>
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
                    aria-label={`删除 ${w.name}`}
                    title="删除"
                    onClick={() => remove(w.id)}
                    className="absolute right-0 bottom-5 grid size-8 place-items-center rounded-full text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="size-4" />
                  </button>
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
