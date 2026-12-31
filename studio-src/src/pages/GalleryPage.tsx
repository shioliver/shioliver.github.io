/* 作品广场：所有发布到网站的作品，游客可以直接体验，创作者可以一键复用 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { Copy, ExternalLink, Image as ImageIcon, Loader2, QrCode, ScanFace, Search, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { api } from '@/api';
import { guideUrl } from '@/config/env';
import { errMsg, fmtTime } from '@/lib/utils';
import { fetchGallery, fetchPublishedScene } from '@/lib/publish';
import { useAuthStore } from '@/stores/auth';

const LANG_SHORT: Record<string, string> = { zh: '中', en: 'EN', fr: 'FR', pt: 'PT', ar: 'عربي' };

export default function GalleryPage() {
  const q = useQuery({ queryKey: ['gallery'], queryFn: () => fetchGallery(), refetchOnWindowFocus: false });
  const nav = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [kw, setKw] = useState('');
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState('');
  const list = (q.data || []).filter((x) => !kw || x.name.includes(kw) || x.subtitle.includes(kw));

  async function remix(slug: string, name: string) {
    setBusy(slug);
    try {
      const s = await fetchPublishedScene(slug);
      if (!s) throw new Error('作品读取失败，请稍后再试');
      const created = await api.createScene({ name: `${name}（复用）`, scene: { ...s, status: 'draft', publishedAt: null, publishedVersion: 0, target: { ...s.target, mindUrl: '', mindHash: '' } } });
      toast.success('已复制到你的工作台');
      nav(`/editor/${created.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="min-h-dvh bg-[radial-gradient(120%_60%_at_50%_0%,#e6eeff_0%,#f6f8fc_60%)] px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-10">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-end gap-3">
          <div className="flex-1">
            <h1 className="flex items-center gap-2 text-[28px] font-semibold tracking-tight"><Sparkles className="size-6 text-primary" />作品广场</h1>
            <p className="mt-1 text-sm text-muted-foreground">用 AR Studio 做的作品都在这里，手机点开就能体验</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索作品" className="pl-9" aria-label="搜索作品" />
          </div>
          {user ? <Button variant="secondary" onClick={() => nav('/')}>回到工作台</Button> : <Button onClick={() => nav('/')}>我也要做一个</Button>}
        </header>

        {q.isLoading ? (
          <Card className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />正在读取作品</Card>
        ) : list.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((w) => (
              <Card key={w.slug} className="flex flex-col overflow-hidden">
                <a href={guideUrl(w.slug)} className="relative block h-44 bg-muted" aria-label={`体验 ${w.name}`}>
                  {w.coverUrl ? <img src={w.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : <ImageIcon className="mx-auto mt-16 size-8 text-slate-400" />}
                  {w.track === 'face' ? <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-ink/75 px-2 py-0.5 text-[11px] text-white"><ScanFace className="size-3" />人脸 AR</span> : null}
                  {qr === w.slug ? (
                    <div className="absolute inset-0 grid place-items-center bg-white/95" onClick={(e) => { e.preventDefault(); setQr(''); }}>
                      <QRCodeSVG value={guideUrl(w.slug)} size={132} />
                    </div>
                  ) : null}
                </a>
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <div className="truncate font-semibold">{w.name}</div>
                  {w.subtitle ? <div className="line-clamp-2 text-xs text-slate-600">{w.subtitle}</div> : null}
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    {w.langs.map((l) => <Badge key={l} variant="muted">{LANG_SHORT[l] || l}</Badge>)}
                    <span className="ml-auto text-[11px] text-muted-foreground">{w.publishedAt ? fmtTime(w.publishedAt) : ''}</span>
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2 pt-3">
                    <Button size="sm" onClick={() => window.open(guideUrl(w.slug), '_blank')}><ExternalLink />体验</Button>
                    <Button size="sm" variant="secondary" onClick={() => setQr(qr === w.slug ? '' : w.slug)}><QrCode />二维码</Button>
                    <Button size="sm" variant="ghost" disabled={busy === w.slug} onClick={() => remix(w.slug, w.name)}>{busy === w.slug ? <Loader2 className="animate-spin" /> : <Copy />}复用</Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            {q.data?.length ? '没有找到匹配的作品' : '广场里还没有作品。在编辑器里点「发布」，作品就会出现在这里（大约 1 分钟后生效）。'}
          </Card>
        )}
      </div>
    </div>
  );
}
