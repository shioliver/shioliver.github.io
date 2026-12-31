/* 数据统计：打开、扫描、讲解、卡片、拍照、语言分布、热门讲解 */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, Info } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/input';
import { useScene, useScenes, useStats } from '@/hooks/api';
import { env } from '@/config/env';
import { LANG_NAMES, LANG_COLORS } from '@/features/scene/constants';
import { LANG_KEYS } from '@/types/scene';
import type { StatsRange } from '@/types/api';

export default function StatsPage() {
  const scenes = useScenes();
  const [sp, setSp] = useSearchParams();
  const [range, setRange] = useState<StatsRange>('7d');
  const id = sp.get('id') || scenes.data?.[0]?.id || '';
  useEffect(() => {
    if (!sp.get('id') && scenes.data?.[0]) setSp({ id: scenes.data[0].id }, { replace: true });
  }, [scenes.data, sp, setSp]);
  const stats = useStats(id, range);
  const scene = useScene(id);
  const s = stats.data;
  const maxDay = Math.max(1, ...(s?.daily || []).map((d) => Math.max(d.scans, d.plays)));
  const langTotal = Math.max(1, ...LANG_KEYS.map((k) => s?.byLang[k] || 0));
  const spotName = (sid: string) => scene.data?.narration.spots.find((x) => x.id === sid)?.name.zh || sid;
  const cards = [
    ['打开次数', s?.visitors ?? 0],
    ['扫描成功', s?.scans ?? 0],
    ['扫描成功率', s ? `${Math.round(s.scanSuccessRate * 100)}%` : '0%'],
    ['讲解播放', s?.plays ?? 0],
    ['卡片打开', s?.cards ?? 0],
    ['拍照次数', s?.photos ?? 0],
  ];
  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-5 pb-10">
        <div className="flex flex-wrap items-end gap-3 pt-2">
          <div className="flex-1">
            <h1 className="flex items-center gap-2 text-[28px] font-semibold tracking-tight"><Activity className="size-6 text-primary" />数据</h1>
            <p className="mt-1 text-sm text-muted-foreground">看看游客怎么使用你的作品</p>
          </div>
          <NativeSelect value={id} onChange={(e) => setSp({ id: e.target.value })} className="w-56" aria-label="选择作品">
            {(scenes.data || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </NativeSelect>
          <NativeSelect value={range} onChange={(e) => setRange(e.target.value as StatsRange)} className="w-28" aria-label="时间范围">
            <option value="7d">近 7 天</option>
            <option value="30d">近 30 天</option>
          </NativeSelect>
        </div>
        {env.useMock ? (
          <div className="flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-700">
            <Info className="mt-0.5 size-4 shrink-0" />
            现在是纯网页版（没有服务器），这里只统计在这台设备上打开的次数。要统计所有游客，需要接入后端（接口已在「接口联调」页写好，部署后端后自动启用）。
          </div>
        ) : null}
        {!id ? <Card className="p-8 text-center text-sm text-muted-foreground">还没有作品。<Link to="/" className="text-primary">去创建</Link></Card> : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {cards.map(([k, v]) => (
                <Card key={String(k)} className="p-4">
                  <div className="text-[11px] text-muted-foreground">{k}</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums">{v}</div>
                </Card>
              ))}
            </div>
            <Card className="p-5">
              <div className="mb-3 flex items-center gap-4 text-sm font-semibold">
                每日趋势
                <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground"><i className="inline-block size-2.5 rounded-full bg-primary" />扫描</span>
                <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground"><i className="inline-block size-2.5 rounded-full bg-emerald-500" />讲解</span>
              </div>
              <div className="flex h-40 items-end gap-1">
                {(s?.daily || []).map((d) => (
                  <div key={d.date} className="flex h-full flex-1 flex-col justify-end gap-0.5" title={`${d.date}：扫描 ${d.scans}，讲解 ${d.plays}`}>
                    <div className="flex flex-1 items-end gap-0.5">
                      <div className="flex-1 rounded-t bg-primary" style={{ height: `${(d.scans / maxDay) * 100}%`, minHeight: d.scans ? 3 : 0 }} />
                      <div className="flex-1 rounded-t bg-emerald-500" style={{ height: `${(d.plays / maxDay) * 100}%`, minHeight: d.plays ? 3 : 0 }} />
                    </div>
                    <div className="text-center text-[9px] text-muted-foreground">{d.date.slice(5)}</div>
                  </div>
                ))}
              </div>
            </Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="p-5">
                <div className="mb-3 text-sm font-semibold">使用语言</div>
                <div className="space-y-2">
                  {LANG_KEYS.map((k) => (
                    <div key={k} className="flex items-center gap-3 text-xs">
                      <span className="w-16 shrink-0">{LANG_NAMES[k]}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${((s?.byLang[k] || 0) / langTotal) * 100}%`, background: LANG_COLORS[k] }} /></div>
                      <span className="w-8 text-right tabular-nums">{s?.byLang[k] || 0}</span>
                    </div>
                  ))}
                </div>
              </Card>
              <Card className="p-5">
                <div className="mb-3 text-sm font-semibold">热门讲解</div>
                {s?.topSpots.length ? (
                  <ol className="space-y-1.5 text-sm">
                    {s.topSpots.map((t, i) => (
                      <li key={t.spotId} className="flex items-center gap-2"><span className="w-5 text-xs text-muted-foreground">{i + 1}</span><span className="flex-1 truncate">{spotName(t.spotId)}</span><span className="tabular-nums text-muted-foreground">{t.plays} 次</span></li>
                    ))}
                  </ol>
                ) : <p className="text-sm text-muted-foreground">还没有讲解播放记录</p>}
              </Card>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
