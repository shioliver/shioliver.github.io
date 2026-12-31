import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { Activity, ArrowUpRight, Box, Clock, Headphones, Languages, Plus, ScanLine, Smartphone, Sparkles, Users } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageError, PageLoader } from '@/components/PageLoader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { MiniBars, SegmentBar, Sparkline } from '@/components/charts';
import { useCreateScene, useScene, useScenes, useStats } from '@/hooks/api';
import { useAuthStore } from '@/stores/auth';
import { guideUrl } from '@/config/env';
import { LANG_COLORS, LANG_NAMES } from '@/features/scene/constants';
import { findSpot, isInteractive } from '@/features/scene/runtime';
import { cn, errMsg, fmtNum, fmtTime } from '@/lib/utils';
import { LANG_KEYS } from '@/types/scene';
import type { StatsRange } from '@/types/api';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

function StatCard({ icon, label, value, unit, children, delay = 0 }: { icon: React.ReactNode; label: string; value: string; unit?: string; children?: React.ReactNode; delay?: number }) {
  return (
    <Card className="animate-fade-up overflow-hidden p-4" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-full bg-muted text-slate-700 [&_svg]:size-[18px]">{icon}</div>
        <div className="min-w-0">
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className="text-[22px] leading-tight font-semibold tabular-nums">
            {value}
            {unit ? <span className="ml-1 text-sm font-normal text-muted-foreground">{unit}</span> : null}
          </div>
        </div>
      </div>
      <div className="mt-3">{children}</div>
    </Card>
  );
}

export default function DashboardPage() {
  const nav = useNavigate();
  const user = useAuthStore((s) => s.user);
  const scenes = useScenes();
  const [range, setRange] = useState<StatsRange>('7d');
  const first = scenes.data?.[0];
  const sceneQ = useScene(first?.id ?? '');
  const stats = useStats(first?.id ?? '', range);
  const [day, setDay] = useState(-1);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const create = useCreateScene();
  const scene = sceneQ.data;

  const hour = new Date().getHours();
  const greet = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 13 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  const s = stats.data;
  const days = s ? s.daily.slice(-7) : [];
  const di = day < 0 ? days.length - 1 : day;
  const totalLang = s ? Object.values(s.byLang).reduce((a, b) => a + b, 0) || 1 : 1;
  const maxLang = s ? Math.max(1, ...Object.values(s.byLang)) : 1;
  const top = (s?.topSpots ?? []).slice(0, 4);
  const maxTop = Math.max(1, ...top.map((t) => t.plays));
  const ta = scene ? scene.assets[scene.target.asset] : undefined;
  const asp = ta && ta.w ? ta.h / ta.w : 1;
  const hotspots = useMemo(() => (scene ? scene.objects.filter(isInteractive).slice(0, 8) : []), [scene]);
  const featured = top[0] && scene ? findSpot(scene, top[0].spotId) : undefined;

  if (scenes.isLoading) return <AppShell><PageLoader /></AppShell>;
  if (scenes.isError) return <AppShell><PageError error={scenes.error} onRetry={() => scenes.refetch()} /></AppShell>;

  return (
    <AppShell>
      <div className="grid gap-5 xl:grid-cols-12">
        {/* ---------- 左：问候 + 讲解热度 ---------- */}
        <div className="space-y-5 xl:col-span-4">
          <h1 className="animate-fade-up pt-2 text-[34px] leading-[1.15] font-semibold tracking-tight">
            {greet}，{user?.name || '管理员'}！
            <br />
            <span className="text-slate-400">今天的川村导览运行得怎么样？</span>
          </h1>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>讲解热度</CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">游客点得最多的地标</p>
              </div>
              <div className="flex rounded-full bg-muted p-1 text-xs">
                {(['7d', '30d'] as StatsRange[]).map((r) => (
                  <button key={r} onClick={() => { setRange(r); setDay(-1); }} className={cn('rounded-full px-3 py-1', range === r ? 'bg-white font-semibold shadow-sm' : 'text-muted-foreground')}>
                    {r === '7d' ? '近 7 天' : '近 30 天'}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="flex justify-between">
                {days.map((d, i) => {
                  const dt = new Date(d.date);
                  return (
                    <button key={d.date} onClick={() => setDay(i)} className={cn('flex w-10 flex-col items-center rounded-2xl py-1.5 text-xs transition', i === di ? 'bg-primary text-white shadow-float' : 'text-slate-400 hover:bg-muted')}>
                      <span className="text-[10px] opacity-80">周{WEEK[dt.getDay()]}</span>
                      <span className="text-sm font-semibold">{dt.getDate()}</span>
                    </button>
                  );
                })}
              </div>
              {days[di] ? (
                <div className="mt-3 flex gap-4 rounded-2xl bg-muted/70 px-4 py-2.5 text-xs">
                  <span>扫码 <b className="text-sm">{days[di].scans}</b></span>
                  <span>讲解播放 <b className="text-sm">{days[di].plays}</b></span>
                </div>
              ) : null}
              <div className="relative mt-4 space-y-3 pl-12">
                <div className="absolute top-2 bottom-2 left-[22px] border-l border-dashed border-slate-300" />
                {top.map((t, i) => {
                  const sp = scene ? findSpot(scene, t.spotId) : undefined;
                  return (
                    <div key={t.spotId} className="relative animate-fade-up" style={{ animationDelay: `${i * 70}ms`, marginLeft: i % 2 ? 28 : 0 }}>
                      <span className="absolute top-3 -left-12 w-8 text-right text-[11px] text-slate-400">#{i + 1}</span>
                      <div className="rounded-2xl bg-white p-3 shadow-soft ring-1 ring-border/60">
                        <div className="flex items-center gap-2">
                          <span className="grid size-8 place-items-center rounded-full" style={{ background: (sp?.color || '#1f6bff') + '1f' }}>{sp?.icon || '📍'}</span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold">{sp?.name.zh || t.spotId}</div>
                            <div className="text-[11px] text-muted-foreground">播放 {fmtNum(t.plays)} 次</div>
                          </div>
                        </div>
                        <div className="mt-2"><SegmentBar value={t.plays / maxTop} color={sp?.color || '#1f6bff'} segments={4} /></div>
                      </div>
                    </div>
                  );
                })}
                {!top.length ? <p className="text-xs text-muted-foreground">暂无数据</p> : null}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ---------- 中：场景主视觉（参考 Carelink 人体模型） ---------- */}
        <div className="relative min-h-[520px] xl:col-span-4">
          <div className="bg-dots absolute inset-0 rounded-[32px] opacity-70" />
          <div className="relative flex h-full flex-col items-center justify-center" style={{ perspective: '1100px' }}>
            {ta ? (
              <div className="relative w-[78%] max-w-[380px] animate-float" style={{ transformStyle: 'preserve-3d' }}>
                <div className="relative" style={{ transform: 'rotateX(52deg) rotateZ(-28deg)', transformStyle: 'preserve-3d', aspectRatio: `${1 / asp}` }}>
                  <div className="absolute inset-[6%] rounded-[30px] bg-brand-500/40 blur-2xl" style={{ transform: 'translateZ(-60px)' }} />
                  <img src={ta.src} alt="" className="relative h-full w-full rounded-[26px] object-cover ring-4 ring-white" style={{ boxShadow: '0 30px 60px -20px rgba(31,107,255,.55)' }} />
                  {hotspots.map((o, i) => (
                    <span key={o.id} className="absolute" style={{ left: `${(o.position[0] + 0.5) * 100}%`, top: `${(0.5 - o.position[1] / asp) * 100}%` }}>
                      <span className="absolute -top-2 -left-2 size-4 rounded-full bg-primary/40 animate-pulse-ring" style={{ animationDelay: `${i * 0.25}s` }} />
                      <span className="absolute -top-2 -left-2 size-4 rounded-full border-2 border-white bg-primary shadow-glow" />
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            {featured ? (
              <div className="glass absolute top-6 right-2 w-48 animate-fade-up rounded-2xl border border-dashed border-primary/40 p-3 shadow-float">
                <div className="flex items-center gap-2 text-xs text-muted-foreground"><Sparkles className="size-3.5 text-primary" />最受欢迎</div>
                <div className="mt-1 text-sm font-semibold">{featured.icon} {featured.name.zh}</div>
                <div className="text-[11px] text-muted-foreground">播放 {fmtNum(top[0].plays)} 次</div>
              </div>
            ) : null}
            {first ? (
              <div className="glass absolute bottom-4 left-1/2 flex w-[min(92%,380px)] -translate-x-1/2 items-center gap-3 rounded-full p-1.5 pl-4 shadow-soft ring-1 ring-white">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{first.name}</div>
                  <div className="text-[11px] text-muted-foreground">{first.publishedVersion ? `已发布 v${first.publishedVersion}` : '未发布'} · {first.objectCount} 个物体</div>
                </div>
                <Button variant="dark" onClick={() => nav(`/editor/${first.id}`)}><Box />编辑场景</Button>
              </div>
            ) : null}
          </div>
        </div>

        {/* ---------- 右：指标卡 + 语言分布 ---------- */}
        <div className="space-y-5 xl:col-span-4">
          <div className="grid grid-cols-2 gap-4">
            <StatCard icon={<ScanLine />} label="扫码次数" value={s ? fmtNum(s.scans) : '—'}>
              <Sparkline data={days.map((d) => d.scans)} color="#ef4444" height={48} className="h-12 w-full" />
            </StatCard>
            <StatCard icon={<Headphones />} label="讲解播放" value={s ? fmtNum(s.plays) : '—'} delay={60}>
              <MiniBars data={days.map((d) => d.plays)} color="#12b886" height={48} />
            </StatCard>
            <StatCard icon={<Activity />} label="识别成功率" value={s ? (s.scanSuccessRate * 100).toFixed(1) : '—'} unit="%" delay={120}>
              <Sparkline data={days.map((d) => d.scans * (0.9 + (d.plays % 7) / 100))} color="#f59f00" height={48} fill={false} className="h-12 w-full" />
            </StatCard>
            <StatCard icon={<Clock />} label="平均停留" value={s ? String(Math.round(s.avgDwellSec / 60 * 10) / 10) : '—'} unit="分钟" delay={180}>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><Users className="size-3.5" />访客 {s ? fmtNum(s.visitors) : '—'} 人</div>
            </StatCard>
          </div>
          <Card className="p-4">
            <div className="flex gap-4">
              <div className="relative w-[44%] shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-400 to-brand-700 p-3">
                {ta ? <img src={ta.src} alt="" className="aspect-square w-full rounded-xl object-cover opacity-90 mix-blend-luminosity" /> : null}
                <div className="absolute inset-5 rounded-xl border-2 border-dashed border-white/70" />
                <Badge variant="default" className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-white/90 text-primary">{first?.publishedVersion ? '已发布' : '草稿'}</Badge>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="grid size-9 place-items-center rounded-full bg-muted"><Languages className="size-4" /></span>
                  <div>
                    <div className="text-sm font-semibold">讲解语言分布</div>
                    <Badge variant="soft">5 种语言</Badge>
                  </div>
                </div>
                <div className="mt-3 space-y-2.5">
                  {LANG_KEYS.map((k) => (
                    <div key={k}>
                      <div className="mb-1 flex justify-between text-xs"><span>{LANG_NAMES[k]}</span><span className="text-muted-foreground tabular-nums">{s ? Math.round((s.byLang[k] / totalLang) * 100) : 0}%</span></div>
                      <SegmentBar value={s ? s.byLang[k] / maxLang : 0} color={LANG_COLORS[k]} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* ---------- 底部：我的场景 + 手机入口 ---------- */}
        <Card className="xl:col-span-8">
          <CardHeader>
            <CardTitle>我的场景</CardTitle>
            <Button variant="secondary" size="sm" onClick={() => setCreating(true)}><Plus />新建场景</Button>
          </CardHeader>
          <CardContent className="grid gap-3 pt-4 sm:grid-cols-2">
            {scenes.data?.map((sc) => (
              <div key={sc.id} className="flex gap-3 rounded-2xl bg-muted/60 p-3">
                {sc.thumbnail ? <img src={sc.thumbnail} alt="" className="size-20 shrink-0 rounded-xl object-cover" /> : <div className="size-20 rounded-xl bg-white" />}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="truncate font-semibold">{sc.name}</span><Badge variant={sc.publishedVersion ? 'success' : 'muted'}>{sc.publishedVersion ? `v${sc.publishedVersion}` : '草稿'}</Badge></div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">更新于 {fmtTime(sc.updatedAt)} · {sc.objectCount} 个物体</div>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => nav(`/editor/${sc.id}`)}>编辑</Button>
                    <Button size="sm" variant="secondary" onClick={() => window.open(guideUrl(sc.slug), '_blank')}>手机页<ArrowUpRight /></Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="flex items-center gap-4 p-5 xl:col-span-4">
          {first ? <div className="rounded-2xl bg-white p-2 ring-1 ring-border"><QRCodeSVG value={guideUrl(first.slug)} size={104} /></div> : null}
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-semibold"><Smartphone className="size-4 text-primary" />手机扫码体验</div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">打开相机扫二维码 → 点「打开相机扫描海报」→ 对准海报，村庄就会浮现。</p>
            <Button size="sm" variant="soft" className="mt-2" onClick={() => nav('/guide')}>海报与二维码</Button>
          </div>
        </Card>
      </div>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent title="新建场景" description="会复制当前识别图作为起点，之后可以在编辑器里更换">
          <Input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="例如：川村 · 村史馆专场" />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCreating(false)}>取消</Button>
            <Button
              disabled={!newName.trim() || create.isPending}
              onClick={async () => {
                try {
                  const sc = await create.mutateAsync({ name: newName.trim() });
                  setCreating(false);
                  nav(`/editor/${sc.id}`);
                } catch (e) {
                  toast.error(errMsg(e));
                }
              }}
            >
              创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
