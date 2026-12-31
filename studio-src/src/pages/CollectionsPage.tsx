/* 合集：多个作品共用一个链接，扫到哪张海报就显示哪个作品 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, ExternalLink, Layers, Loader2, Plus, Send, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { useScenes } from '@/hooks/api';
import { collectionUrl, env } from '@/config/env';
import { errMsg, fmtTime } from '@/lib/utils';
import { newId } from '@/features/scene/normalize';
import { compileMindTargets } from '@/lib/mind';
import { deleteCollection, fetchPublishedScene, githubPublishedAt, listCollections, publishCollectionToGitHub, saveCollection, type Collection } from '@/lib/publish';
import { publishReady, usePublishStore } from '@/stores/publish';

export default function CollectionsPage() {
  const scenes = useScenes();
  const pub = usePublishStore();
  const nav = useNavigate();
  const [list, setList] = useState<Collection[]>([]);
  const [ghPub, setGhPub] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Collection | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [pct, setPct] = useState<number | null>(null);

  const refresh = () => listCollections().then(setList);
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    const ws = scenes.data || [];
    Promise.all(ws.map(async (w) => [w.slug, (await githubPublishedAt(w.slug)) || ''] as const)).then((rows) => setGhPub(Object.fromEntries(rows)));
  }, [scenes.data]);

  const works = (scenes.data || []).filter((w) => ghPub[w.slug]);
  const nameOf = (slug: string) => (scenes.data || []).find((w) => w.slug === slug)?.name || slug;

  function startNew() {
    const id = newId('col');
    setEditing({ id, slug: id.replace(/^col_/, 'c'), name: '新合集', items: [], updatedAt: new Date().toISOString(), publishedAt: null });
    setLog([]);
  }
  async function save(c: Collection) {
    const next = { ...c, updatedAt: new Date().toISOString() };
    await saveCollection(next);
    setEditing(next);
    refresh();
    return next;
  }
  async function publish(c: Collection) {
    if (!env.useMock) return toast('接入后端后，合集发布由后端提供');
    if (!publishReady(pub)) {
      toast('请先在「设置」里填写 GitHub 发布信息');
      return nav('/settings?tab=publish');
    }
    if (c.items.length < 1) return toast('请至少选择 1 个作品');
    setBusy(true);
    setLog([]);
    const add = (m: string) => setLog((l) => [...l, m]);
    try {
      const saved = await save(c);
      add('读取已发布的作品…');
      const srcs: string[] = [];
      for (const slug of saved.items) {
        const s = await fetchPublishedScene(slug, pub.dir);
        if (!s) throw new Error(`作品「${nameOf(slug)}」在网站上还读不到：可能刚发布还没生效，请 1 分钟后再试`);
        const ta = s.assets[s.target.asset];
        if (!ta) throw new Error(`作品「${nameOf(slug)}」没有识别图`);
        srcs.push(ta.src);
      }
      add(`生成 ${srcs.length} 张识别图的识别数据（每张约 10~60 秒，请不要关闭页面）…`);
      setPct(0);
      const mind = await compileMindTargets(srcs, (p) => setPct(Math.round(p)));
      setPct(null);
      await publishCollectionToGitHub(pub, saved, mind, add);
      const done = { ...saved, publishedAt: new Date().toISOString() };
      await saveCollection(done);
      setEditing(done);
      refresh();
      add('✅ 已发布，GitHub 大约 1 分钟后生效');
    } catch (e) {
      add('❌ ' + errMsg(e));
    } finally {
      setBusy(false);
      setPct(null);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 pb-10">
        <div className="flex flex-wrap items-end gap-3 pt-2">
          <div className="flex-1">
            <h1 className="text-[28px] font-semibold tracking-tight">合集</h1>
            <p className="mt-1 text-sm text-muted-foreground">把多个作品放进一个链接：游客扫一个二维码，对准哪张海报就显示哪个作品，适合一条街、一个展馆的多个点位。</p>
          </div>
          <Button onClick={startNew}><Plus />新建合集</Button>
        </div>

        {editing ? (
          <Card className="space-y-4 p-5">
            <div className="space-y-1.5">
              <Label htmlFor="col-name">合集名称</Label>
              <Input id="col-name" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </div>
            <div>
              <div className="mb-2 text-sm font-semibold">选择作品 <span className="font-normal text-muted-foreground">（只能选已经发布到网站的作品）</span></div>
              {works.length ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {works.map((w) => {
                    const on = editing.items.includes(w.slug);
                    return (
                      <label key={w.id} className="flex cursor-pointer items-center gap-3 rounded-2xl bg-muted/60 p-2.5">
                        <input type="checkbox" checked={on} onChange={() => setEditing({ ...editing, items: on ? editing.items.filter((x) => x !== w.slug) : [...editing.items, w.slug] })} />
                        {w.thumbnail ? <img src={w.thumbnail} alt="" className="size-12 rounded-xl object-cover" /> : null}
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{w.name}</div>
                          <div className="text-[11px] text-muted-foreground">发布于 {fmtTime(ghPub[w.slug])}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-700">还没有发布到网站的作品。先在编辑器里点「发布」，再回来组合集。</p>
              )}
            </div>
            {editing.items.length ? (
              <div>
                <div className="mb-2 text-sm font-semibold">识别顺序</div>
                <div className="space-y-1.5">
                  {editing.items.map((slug, i) => (
                    <div key={slug} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
                      <span className="w-5 text-xs text-muted-foreground">{i + 1}</span>
                      <span className="flex-1 truncate">{nameOf(slug)}</span>
                      <Button size="iconSm" variant="ghost" aria-label="上移" disabled={i === 0} onClick={() => { const a = [...editing.items]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setEditing({ ...editing, items: a }); }}><ArrowUp /></Button>
                      <Button size="iconSm" variant="ghost" aria-label="下移" disabled={i === editing.items.length - 1} onClick={() => { const a = [...editing.items]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; setEditing({ ...editing, items: a }); }}><ArrowDown /></Button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {log.length ? (
              <div className="space-y-1 rounded-2xl bg-ink p-4 font-mono text-xs text-slate-200">
                {log.map((l, i) => <div key={i}>{l}</div>)}
                {pct !== null ? <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div> : null}
              </div>
            ) : null}
            {editing.publishedAt ? (
              <div className="flex items-center gap-4 rounded-2xl bg-brand-50 p-4">
                <div className="rounded-xl bg-white p-2"><QRCodeSVG value={collectionUrl(editing.slug)} size={96} /></div>
                <div className="min-w-0 text-sm">
                  <div className="font-semibold">合集链接</div>
                  <a className="break-all text-xs text-primary" href={collectionUrl(editing.slug)} target="_blank" rel="noreferrer">{collectionUrl(editing.slug)}</a>
                </div>
              </div>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditing(null)} disabled={busy}>关闭</Button>
              <Button variant="secondary" onClick={() => save(editing).then(() => toast.success('已保存'))} disabled={busy}>保存</Button>
              <Button onClick={() => publish(editing)} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Send />}{busy ? '发布中' : '发布合集'}</Button>
            </div>
          </Card>
        ) : null}

        {list.length ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {list.map((c) => (
              <Card key={c.id} className="flex flex-col gap-2 p-4">
                <div className="flex items-center gap-2">
                  <Layers className="size-4 text-primary" />
                  <span className="flex-1 truncate font-semibold">{c.name}</span>
                  <Badge variant={c.publishedAt ? 'success' : 'muted'}>{c.publishedAt ? '已发布' : '草稿'}</Badge>
                </div>
                <div className="text-xs text-muted-foreground">{c.items.length} 个作品 · 更新于 {fmtTime(c.updatedAt)}</div>
                <div className="truncate text-xs text-slate-600">{c.items.map(nameOf).join('、') || '还没有选作品'}</div>
                <div className="mt-1 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => { setEditing(c); setLog([]); }}>编辑</Button>
                  {c.publishedAt ? <Button size="sm" variant="secondary" onClick={() => window.open(collectionUrl(c.slug), '_blank')}><ExternalLink />打开</Button> : null}
                  <Button size="sm" variant="ghost" className="text-red-600" onClick={async () => { await deleteCollection(c.id); refresh(); toast('已删除（网站上已发布的文件会保留）'); }}><Trash2 />删除</Button>
                </div>
              </Card>
            ))}
          </div>
        ) : !editing ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">还没有合集。点右上角「新建合集」开始。</Card>
        ) : null}
      </div>
    </AppShell>
  );
}
