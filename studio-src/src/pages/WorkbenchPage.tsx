/* 工作台：上面是 Agent 对话框，下面按分区管理项目（最近 / 未分类 / 各项目 / 模板 / 已发布 / 回收站） */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDownUp, Check, FolderInput, FolderPlus, Image as ImageIcon, Loader2, MoreHorizontal, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageError } from '@/components/PageLoader';
import { api } from '@/api';
import { qk, useScenes } from '@/hooks/api';
import { cn, errMsg, fmtTime } from '@/lib/utils';
import { Composer } from '@/features/workbench/Composer';
import { askConfirm, askText } from '@/components/AskDialog';
import { loadTemplateScene, TEMPLATES } from '@/features/templates/templates';
import {
  createProject, deleteProject, listProjects, listTrash, moveSceneToProject, moveToTrash, purgeTrash, renameProject, restoreFromTrash, trashDays, useWorkbenchStore, zoneProject, type Zone,
} from '@/lib/projects';
import type { SceneSummary } from '@/types/api';

const tplKey = (id: string) => `tpl-scene:${id}`;
const DND = 'application/x-ar-scene';
type Sort = 'updated' | 'name';

export default function WorkbenchPage() {
  const scenes = useScenes();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { zone, setZone } = useWorkbenchStore();
  const projects = useQuery({ queryKey: ['projects'], queryFn: listProjects });
  const trash = useQuery({ queryKey: ['trash'], queryFn: listTrash });
  const [busy, setBusy] = useState('');
  const [kw, setKw] = useState('');
  const [sort, setSort] = useState<Sort>('updated');
  const [menu, setMenu] = useState('');
  const [renaming, setRenaming] = useState('');
  const [dropOn, setDropOn] = useState('');
  const refresh = () => {
    qc.invalidateQueries({ queryKey: qk.scenes });
    qc.invalidateQueries({ queryKey: ['projects'] });
    qc.invalidateQueries({ queryKey: ['trash'] });
  };
  useEffect(() => {
    const f = () => refresh();
    window.addEventListener('ar-studio-synced', f);
    return () => window.removeEventListener('ar-studio-synced', f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const plist = projects.data ?? [];
  useEffect(() => {
    if (zone.startsWith('p:') && projects.data && !plist.some((p) => `p:${p.id}` === zone)) setZone('recent');
  }, [zone, projects.data, plist, setZone]);

  const all = scenes.data ?? [];
  const tplIds = new Set(TEMPLATES.map((t) => localStorage.getItem(tplKey(t.id)) || ''));
  const count = (z: Zone) => all.filter((w) => inZone(w, z)).length;
  function inZone(w: SceneSummary, z: Zone) {
    if (z === 'recent') return true;
    if (z === 'unsorted') return !w.project || !plist.some((p) => p.id === w.project);
    if (z === 'published') return !!w.publishedVersion;
    if (z.startsWith('p:')) return w.project === z.slice(2);
    return false;
  }
  const list = useMemo(() => {
    const r = all.filter((w) => inZone(w, zone) && (!kw || w.name.toLowerCase().includes(kw.toLowerCase())));
    return r.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name, 'zh') : (b.updatedAt || '').localeCompare(a.updatedAt || '')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, zone, kw, sort, plist]);

  async function createBlank() {
    setBusy('blank');
    try {
      const scene = await loadTemplateScene('blank');
      const created = await api.createScene({ name: '未命名场景', scene: { ...scene, settings: { ...scene.settings, project: zoneProject(zone) } } });
      refresh();
      nav(`/editor/${created.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  }
  async function openTemplate(id: string, title: string) {
    const existing = localStorage.getItem(tplKey(id));
    if (existing && all.some((w) => w.id === existing)) return nav(`/editor/${existing}`);
    setBusy('tpl:' + id);
    try {
      const scene = await loadTemplateScene(id);
      const created = await api.createScene({ name: title, scene: { ...scene, settings: { ...scene.settings, project: zoneProject(zone) } } });
      localStorage.setItem(tplKey(id), created.id);
      refresh();
      nav(`/editor/${created.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  }
  async function copyFromTemplate(id: string, title: string) {
    setBusy('tpl:' + id);
    try {
      const scene = await loadTemplateScene(id);
      const created = await api.createScene({ name: `${title} 副本`, scene: { ...scene, settings: { ...scene.settings, project: zoneProject(zone) } } });
      refresh();
      nav(`/editor/${created.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  }
  async function remove(id: string) {
    setMenu('');
    try {
      const t = await moveToTrash(id);
      refresh();
      toast(`已移到回收站：「${t.name}」`, { action: { label: '撤销', onClick: async () => { await restoreFromTrash(id); refresh(); } } });
    } catch (e) {
      toast.error(errMsg(e));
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
  async function moveTo(id: string, pid: string) {
    setMenu('');
    try {
      await moveSceneToProject(id, pid);
      refresh();
      toast.success(pid ? `已移到「${plist.find((p) => p.id === pid)?.name}」` : '已移到未分类');
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  async function newProject() {
    const name = await askText({ title: '新建项目', value: '新项目', placeholder: '项目名称', ok: '创建' });
    if (name === null) return;
    const p = await createProject(name);
    refresh();
    setZone(`p:${p.id}`);
  }

  const ZONES: { z: Zone; label: string; n?: number }[] = [
    { z: 'recent', label: '最近', n: all.length },
    { z: 'unsorted', label: '未分类', n: count('unsorted') },
    ...plist.map((p) => ({ z: `p:${p.id}` as Zone, label: p.name, n: count(`p:${p.id}`) })),
    { z: 'templates', label: '模板', n: TEMPLATES.length - 1 },
    { z: 'published', label: '已发布', n: count('published') },
    { z: 'trash', label: '回收站', n: trash.data?.length ?? 0 },
  ];
  const curProject = zone.startsWith('p:') ? plist.find((p) => `p:${p.id}` === zone) : undefined;

  const Thumb = ({ src }: { src?: string }) => (
    <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-muted ring-1 ring-border">
      {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" /> : <div className="grid h-full place-items-center"><ImageIcon className="size-7 text-slate-300" /></div>}
    </div>
  );

  return (
    <AppShell>
      <div className="mx-auto flex max-w-6xl flex-col items-center pb-12">
        <div className="flex w-full max-w-3xl flex-col items-center pt-[6vh] pb-10">
          <Composer />
        </div>

        <section className="w-full">
          {/* 分区 */}
          <div className="scrollbar-none -mx-1 mb-4 flex items-center gap-1 overflow-x-auto px-1 pb-1" role="tablist" aria-label="分区">
            {ZONES.map((t) => (
              <button
                key={t.z}
                role="tab"
                aria-selected={zone === t.z}
                onClick={() => setZone(t.z)}
                onDragOver={(e) => { if (t.z.startsWith('p:') || t.z === 'unsorted' || t.z === 'trash') { e.preventDefault(); setDropOn(t.z); } }}
                onDragLeave={() => setDropOn('')}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropOn('');
                  const id = e.dataTransfer.getData(DND);
                  if (!id) return;
                  if (t.z === 'trash') remove(id);
                  else moveTo(id, t.z === 'unsorted' ? '' : t.z.slice(2));
                }}
                className={cn(
                  'flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium transition',
                  zone === t.z ? 'bg-primary text-white shadow-float' : 'text-slate-600 hover:bg-white',
                  dropOn === t.z && 'ring-2 ring-primary ring-offset-2',
                )}
              >
                <span className="max-w-[10rem] truncate">{t.label}</span>
                {t.n ? <span className={cn('rounded-md px-1.5 text-[11px] tabular-nums', zone === t.z ? 'bg-white/20' : 'bg-muted text-muted-foreground')}>{t.n}</span> : null}
              </button>
            ))}
            <button onClick={newProject} className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm text-slate-500 hover:bg-white hover:text-primary"><FolderPlus className="size-4" />新建项目</button>
          </div>

          {/* 工具行 */}
          {zone !== 'templates' && zone !== 'trash' ? (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {curProject ? (
                renaming === curProject.id ? (
                  <input
                    autoFocus
                    defaultValue={curProject.name}
                    aria-label="项目名称"
                    onBlur={async (e) => { await renameProject(curProject.id, e.target.value); setRenaming(''); refresh(); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenaming(''); }}
                    className="h-9 rounded-xl border border-primary bg-white px-3 text-sm outline-none"
                  />
                ) : (
                  <div className="flex items-center gap-1">
                    <h2 className="text-base font-semibold">{curProject.name}</h2>
                    <button aria-label="重命名项目" onClick={() => setRenaming(curProject.id)} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-white hover:text-foreground"><Pencil className="size-4" /></button>
                    <button
                      aria-label="删除项目"
                      onClick={async () => {
                        if (!(await askConfirm({ title: `删除项目「${curProject.name}」？`, desc: '里面的场景会移到「未分类」，不会被删除。', ok: '删除项目', danger: true }))) return;
                        await deleteProject(curProject.id);
                        setZone('unsorted');
                        refresh();
                      }}
                      className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                    ><Trash2 className="size-4" /></button>
                  </div>
                )
              ) : null}
              <div className="relative ml-auto w-full sm:w-56">
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索场景" aria-label="搜索场景" className="h-9 w-full rounded-xl border border-input bg-white pr-8 pl-9 text-sm outline-none focus:border-primary" />
                {kw ? <button aria-label="清除" onClick={() => setKw('')} className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400"><X className="size-4" /></button> : null}
              </div>
              <button onClick={() => setSort(sort === 'updated' ? 'name' : 'updated')} className="flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-slate-600 hover:bg-white" title="切换排序">
                <ArrowDownUp className="size-4" />{sort === 'updated' ? '按更新时间' : '按名称'}
              </button>
            </div>
          ) : null}

          {scenes.isError ? <PageError error={scenes.error} onRetry={() => scenes.refetch()} /> : zone === 'trash' ? (
            <TrashView onChanged={refresh} />
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">
              {zone !== 'published' ? (
                <button onClick={createBlank} disabled={!!busy} className="group text-left" aria-label="新增场景">
                  <div className="grid aspect-[4/3] place-items-center rounded-2xl border-2 border-dashed border-slate-300 bg-white/60 text-slate-400 transition group-hover:border-primary group-hover:text-primary">
                    {busy === 'blank' ? <Loader2 className="size-7 animate-spin" /> : <Plus className="size-8 stroke-[1.5]" />}
                  </div>
                  <div className="mt-2 truncate text-sm font-semibold">新增场景</div>
                  <div className="truncate text-xs text-muted-foreground">{curProject ? `放进「${curProject.name}」` : '从空白场景开始'}</div>
                </button>
              ) : null}
              {zone === 'templates' || zone === 'recent'
                ? TEMPLATES.filter((t) => t.id !== 'blank').map((t) => (
                    <div key={t.id} className="group relative">
                      <button onClick={() => (zone === 'templates' ? copyFromTemplate(t.id, t.title) : openTemplate(t.id, t.title))} disabled={!!busy} className="block w-full text-left">
                        <div className="relative">
                          <Thumb src={t.cover} />
                          <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-white">模板</span>
                          {busy === 'tpl:' + t.id ? <div className="absolute inset-0 grid place-items-center rounded-2xl bg-white/60"><Loader2 className="size-6 animate-spin text-primary" /></div> : null}
                        </div>
                        <div className="mt-2 truncate text-sm font-semibold">{t.title}</div>
                        <div className="truncate text-xs text-muted-foreground">{zone === 'templates' ? '点击用它新建一个场景' : t.tags.join(' · ')}</div>
                      </button>
                    </div>
                  ))
                : null}
              {zone !== 'templates'
                ? list.filter((w) => zone !== 'recent' || !tplIds.has(w.id)).map((w) => (
                    <div key={w.id} className="group relative" draggable onDragStart={(e) => { e.dataTransfer.setData(DND, w.id); e.dataTransfer.effectAllowed = 'move'; }}>
                      <button onClick={() => nav(`/editor/${w.id}`)} className="block w-full text-left" aria-label={`打开 ${w.name}`}>
                        <div className="relative">
                          <Thumb src={w.thumbnail} />
                          {w.publishedVersion ? <span className="absolute top-2 left-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-semibold text-white">已发布</span> : null}
                        </div>
                        <div className="mt-2 truncate pr-16 text-sm font-semibold">{w.name}</div>
                        <div className="truncate pr-16 text-xs text-muted-foreground">
                          {fmtTime(w.updatedAt)}
                          {zone === 'recent' || zone === 'published' ? ` · ${plist.find((p) => p.id === w.project)?.name || '未分类'}` : ''}
                        </div>
                      </button>
                      <div className="absolute right-0 bottom-5 flex items-center">
                        <button aria-label="更多" title="移动 / 复制" onClick={() => setMenu(menu === w.id ? '' : w.id)} className="grid size-8 place-items-center rounded-full text-slate-400 transition hover:bg-muted hover:text-foreground"><MoreHorizontal className="size-4" /></button>
                        <button aria-label={`删除 ${w.name}`} title="移到回收站" onClick={() => remove(w.id)} className="grid size-8 place-items-center rounded-full text-slate-400 transition hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
                      </div>
                      {menu === w.id ? (
                        <>
                          <div className="fixed inset-0 z-10" onClick={() => setMenu('')} />
                          <div className="absolute right-0 bottom-14 z-20 w-48 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-border">
                            <div className="px-3 pt-1 pb-1 text-[11px] text-muted-foreground">移到项目</div>
                            {[{ id: '', name: '未分类' }, ...plist].map((p) => (
                              <button key={p.id || 'none'} onClick={() => moveTo(w.id, p.id)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted">
                                <FolderInput className="size-4 text-slate-400" /><span className="flex-1 truncate">{p.name}</span>{(w.project || '') === p.id ? <Check className="size-4 text-primary" /> : null}
                              </button>
                            ))}
                            <div className="my-1 border-t" />
                            <button onClick={() => duplicate(w.id)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-muted">复制一份</button>
                          </div>
                        </>
                      ) : null}
                    </div>
                  ))
                : null}
              {scenes.isLoading ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />读取中</div> : null}
              {!scenes.isLoading && zone !== 'templates' && zone !== 'recent' && !list.length ? (
                <p className="col-span-full py-6 text-center text-sm text-muted-foreground">{kw ? '没有找到匹配的场景' : zone === 'published' ? '还没有发布过的场景' : '这里还没有场景，点「新增场景」，或者把其他场景拖到上面的分区标签上'}</p>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function TrashView({ onChanged }: { onChanged: () => void }) {
  const trash = useQuery({ queryKey: ['trash'], queryFn: listTrash });
  const list = trash.data ?? [];
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <p className="flex-1 text-sm text-muted-foreground">删除的场景会在这里保留 {trashDays} 天，之后自动清除。</p>
        {list.length ? <button onClick={async () => { if (await askConfirm({ title: '清空回收站？', desc: '清空后无法恢复。', ok: '清空', danger: true })) { await purgeTrash(); onChanged(); } }} className="text-sm text-red-600 hover:underline">清空回收站</button> : null}
      </div>
      {list.length ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">
          {list.map((t) => (
            <div key={t.id}>
              <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-muted opacity-70 ring-1 ring-border grayscale">
                {t.thumbnail ? <img src={t.thumbnail} alt="" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="mt-2 truncate text-sm font-semibold">{t.name}</div>
              <div className="text-xs text-muted-foreground">删除于 {fmtTime(t.deletedAt)}</div>
              <div className="mt-1.5 flex gap-1">
                <button onClick={async () => { await restoreFromTrash(t.id); onChanged(); toast.success('已恢复'); }} className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-primary hover:bg-accent"><RotateCcw className="size-3.5" />恢复</button>
                <button onClick={async () => { if (await askConfirm({ title: `彻底删除「${t.name}」？`, desc: '删除后无法恢复。', ok: '彻底删除', danger: true })) { await purgeTrash(t.id); onChanged(); } }} className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs text-red-600 hover:bg-red-50">彻底删除</button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">回收站是空的</p>
      )}
    </div>
  );
}
