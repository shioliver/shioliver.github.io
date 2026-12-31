/* 个人创作工作台：创作输入框、我的作品、模板 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Activity, ArrowRight, Copy, ExternalLink, Image as ImageIcon, Layers, Loader2, PenLine, Send, Sparkles, Trash2, Wand } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageError } from '@/components/PageLoader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { api } from '@/api';
import { qk, useScenes } from '@/hooks/api';
import { useAuthStore } from '@/stores/auth';
import { guideUrl } from '@/config/env';
import { errMsg, fmtTime } from '@/lib/utils';
import { Composer } from '@/features/workbench/Composer';
import { loadTemplateScene, TEMPLATES } from '@/features/templates/templates';

function greet() {
  const h = new Date().getHours();
  return h < 6 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好';
}

export default function WorkbenchPage() {
  const user = useAuthStore((s) => s.user);
  const scenes = useScenes();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [busy, setBusy] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: qk.scenes });

  async function useTemplate(id: string, title: string) {
    setBusy('tpl:' + id);
    try {
      const scene = await loadTemplateScene(id);
      const created = await api.createScene({ name: id === 'blank' ? '未命名作品' : title, scene });
      refresh();
      nav(`/editor/${created.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  }
  async function duplicate(id: string) {
    setBusy('dup:' + id);
    try {
      const s = await api.getScene(id);
      await api.createScene({ name: `${s.settings.name} 副本`, scene: s });
      refresh();
      toast.success('已复制');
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
        action: {
          label: '撤销',
          onClick: async () => {
            await api.createScene({ name: s.settings.name, scene: s });
            refresh();
          },
        },
      });
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  const all = scenes.data ?? [];
  const [filter, setFilter] = useState<'all' | 'draft' | 'pub'>('all');
  const list = all.filter((w) => filter === 'all' || (filter === 'pub' ? !!w.publishedVersion : !w.publishedVersion));
  const recent = [...all].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];
  const pubCount = all.filter((w) => w.publishedVersion).length;
  const STEPS = [
    { icon: Wand, title: '① 创作', text: '上传图片说一句话，或套用模板' },
    { icon: PenLine, title: '② 编辑', text: '拖动摆放，或对 Agent 说怎么改' },
    { icon: Send, title: '③ 发布', text: '一键发布，得到链接和二维码' },
    { icon: Activity, title: '④ 运营', text: '组合集、上广场、看数据' },
  ];
  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-8 pb-10">
        <div className="pt-2">
          <h1 className="text-[30px] font-semibold tracking-tight">{greet()}{user?.name ? `，${user.name}` : ''}</h1>
          <p className="mt-1 text-muted-foreground">上传图片，说出你想要的效果，Agent 会帮你做成可以扫码的 AR 作品。</p>
        </div>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="使用流程">
          {STEPS.map((s) => (
            <div key={s.title} className="flex items-center gap-3 rounded-2xl bg-white/70 p-3 ring-1 ring-border">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-primary"><s.icon className="size-4" /></div>
              <div className="min-w-0">
                <div className="text-sm font-semibold">{s.title}</div>
                <div className="truncate text-[11.5px] text-muted-foreground">{s.text}</div>
              </div>
            </div>
          ))}
        </div>

        {recent ? (
          <Card className="flex flex-wrap items-center gap-4 p-4">
            <div className="size-16 shrink-0 overflow-hidden rounded-2xl bg-muted">{recent.thumbnail ? <img src={recent.thumbnail} alt="" className="h-full w-full object-cover" /> : null}</div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-muted-foreground">继续上次的作品</div>
              <div className="truncate font-semibold">{recent.name}</div>
              <div className="text-xs text-muted-foreground">更新于 {fmtTime(recent.updatedAt)} · {recent.publishedVersion ? `已发布 v${recent.publishedVersion}` : '草稿，还没发布'}</div>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => nav(`/editor/${recent.id}`)}><PenLine />继续编辑</Button>
              {recent.publishedVersion ? <Button variant="secondary" onClick={() => window.open(guideUrl(recent.slug), '_blank')}><ExternalLink />手机页</Button> : null}
            </div>
          </Card>
        ) : null}

        <section>
          <div className="mb-3 flex items-baseline gap-3">
            <h2 className="text-lg font-semibold">开始创作</h2>
            <span className="text-xs text-muted-foreground">用一句话让 Agent 生成，或者从下面的模板开始</span>
          </div>
          <Composer />
        </section>

        <section>
          <div className="mb-3 flex items-baseline gap-3">
            <h2 className="text-lg font-semibold">模板</h2>
            <span className="text-xs text-muted-foreground">直接套用，再用 Agent 改成你的内容</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TEMPLATES.map((t, i) => (
              <Card key={t.id} className="flex flex-col overflow-hidden">
                <div className="relative grid h-40 place-items-center bg-muted">
                  {t.cover ? <img src={t.cover} alt="" className="h-full w-full object-cover" /> : <ImageIcon className="size-7 text-slate-400" />}
                  {i === 0 ? <Badge variant="default" className="absolute top-3 left-3">推荐</Badge> : null}
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-4">
                  <div className="font-semibold">{t.title}</div>
                  <p className="text-xs leading-relaxed text-muted-foreground">{t.summary}</p>
                  <div className="flex flex-wrap gap-1">{t.tags.map((x) => <Badge key={x} variant="muted">{x}</Badge>)}</div>
                  <div className="mt-auto pt-3">
                    <Button size="sm" disabled={!!busy} onClick={() => useTemplate(t.id, t.title)}>
                      {busy === 'tpl:' + t.id ? <Loader2 className="animate-spin" /> : null}使用模板
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-baseline gap-3">
            <h2 className="text-lg font-semibold">我的作品</h2>
            <span className="text-xs text-muted-foreground">{scenes.isLoading ? '读取中' : `共 ${all.length} 个 · 已发布 ${pubCount} 个`}</span>
            <div className="ml-auto flex gap-1 rounded-full bg-muted p-1 text-xs">
              {([['all', '全部'], ['draft', '草稿'], ['pub', '已发布']] as const).map(([k, v]) => (
                <button key={k} onClick={() => setFilter(k)} className={filter === k ? 'rounded-full bg-white px-3 py-1 font-semibold text-primary shadow-sm' : 'px-3 py-1 text-muted-foreground'}>{v}</button>
              ))}
            </div>
          </div>
          {scenes.isError ? (
            <PageError error={scenes.error} onRetry={() => scenes.refetch()} />
          ) : scenes.isLoading ? (
            <Card className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />正在读取你的作品</Card>
          ) : list.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((w) => (
                <Card key={w.id} className="flex flex-col overflow-hidden">
                  <button className="h-40 bg-muted" onClick={() => nav(`/editor/${w.id}`)} aria-label={`编辑 ${w.name}`}>
                    {w.thumbnail ? <img src={w.thumbnail} alt="" className="h-full w-full object-cover" /> : <ImageIcon className="mx-auto size-7 text-slate-400" />}
                  </button>
                  <div className="flex flex-1 flex-col gap-1 p-4">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold">{w.name}</span>
                      <Badge variant={w.publishedVersion ? 'success' : 'muted'}>{w.publishedVersion ? `已发布 v${w.publishedVersion}` : '草稿'}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">更新于 {fmtTime(w.updatedAt)} · {w.objectCount} 个物体</div>
                    <div className="mt-auto flex flex-wrap gap-2 pt-3">
                      <Button size="sm" onClick={() => nav(`/editor/${w.id}`)}><PenLine />继续编辑</Button>
                      {w.publishedVersion ? <Button size="sm" variant="secondary" onClick={() => window.open(guideUrl(w.slug), '_blank')}><ExternalLink />手机页</Button> : null}
                      <Button size="sm" variant="ghost" disabled={busy === 'dup:' + w.id} onClick={() => duplicate(w.id)}><Copy />复制</Button>
                      <Button size="sm" variant="ghost" className="text-red-600" onClick={() => remove(w.id)}><Trash2 />删除</Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="p-8 text-center text-sm text-muted-foreground">{all.length ? '这个分类下没有作品' : '还没有作品。在上面用一句话生成，或者套用一个模板。'}</Card>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-baseline gap-3">
            <h2 className="text-lg font-semibold">发布之后</h2>
            <span className="text-xs text-muted-foreground">让更多人看到，并了解他们怎么用</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { icon: Layers, title: '组合集', text: '多张海报共用一个二维码', to: '/collections' },
              { icon: Sparkles, title: '作品广场', text: '公开展示，别人可以体验和复用', to: '/gallery' },
              { icon: Activity, title: '看数据', text: '扫描、讲解、拍照次数和语言分布', to: '/stats' },
            ].map((x) => (
              <button key={x.to} onClick={() => nav(x.to)} className="group flex items-center gap-3 rounded-3xl bg-white p-4 text-left shadow-soft ring-1 ring-border transition hover:ring-primary">
                <div className="grid size-10 place-items-center rounded-2xl bg-accent text-primary"><x.icon className="size-5" /></div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{x.title}</div>
                  <div className="text-xs text-muted-foreground">{x.text}</div>
                </div>
                <ArrowRight className="size-4 text-slate-400 group-hover:text-primary" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
