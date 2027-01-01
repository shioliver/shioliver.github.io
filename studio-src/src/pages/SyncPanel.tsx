/* 设置 → 项目同步：用一个 GitHub 仓库在多台设备之间同步草稿和项目分区 */
import { useState } from 'react';
import { CircleCheck, CircleX, Loader2, RefreshCw, Zap } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn, errMsg, fmtTime } from '@/lib/utils';
import { checkSyncRepo, syncNow, useSyncStatus, useSyncStore } from '@/lib/sync';
import { usePublishStore } from '@/stores/publish';

export function SyncPanel() {
  const s = useSyncStore();
  const status = useSyncStatus();
  const token = usePublishStore((x) => x.token);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    setTest(null);
    try {
      const r = await checkSyncRepo();
      setTest({ ok: true, text: `可以写入 ${r.name}${r.private ? '（私有仓库）' : '（公开仓库：草稿会被别人看到，建议改成私有）'}` });
    } catch (e) {
      setTest({ ok: false, text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">项目同步（GitHub）</h2>
        <p className="mt-1 text-sm text-muted-foreground">所有草稿、项目分区和回收站记录存到一个 GitHub 仓库，在 iPad、电脑、手机上登录同一个仓库就能看到同样的项目。</p>
      </div>
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3">
          <div className="flex-1">
            <div className="text-sm font-medium">开启同步</div>
            <div className="text-xs text-muted-foreground">打开页面、切回页面、有修改后 10 秒会自动同步</div>
          </div>
          <Switch checked={s.enabled} onCheckedChange={(v) => s.patch({ enabled: v })} />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="sy-owner">用户名</Label><Input id="sy-owner" value={s.owner} onChange={(e) => s.patch({ owner: e.target.value.trim() })} /></div>
          <div className="space-y-1.5"><Label htmlFor="sy-repo">同步仓库</Label><Input id="sy-repo" value={s.repo} onChange={(e) => s.patch({ repo: e.target.value.trim() })} /></div>
          <div className="space-y-1.5"><Label htmlFor="sy-branch">分支</Label><Input id="sy-branch" value={s.branch} onChange={(e) => s.patch({ branch: e.target.value.trim() })} /></div>
        </div>
        <ol className="list-decimal space-y-1 rounded-2xl bg-brand-50 p-4 pl-8 text-xs leading-relaxed text-brand-700">
          <li>在 GitHub 新建一个私有仓库，例如 ar-studio-data，勾选「Add a README」（仓库不能是空的）。</li>
          <li>令牌和「网站发布」共用：编辑那个细粒度令牌，把这个新仓库也加进 Repository access，Contents 保持读写。</li>
          <li>每台设备都在这里填同一个仓库并打开同步。</li>
        </ol>
        {!token ? <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-700">还没有填写 GitHub 令牌，请先到「网站发布」标签页填写。</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={check} disabled={busy || !token || !s.enabled}>{busy ? <Loader2 className="animate-spin" /> : <Zap />}测试仓库</Button>
          <Button onClick={() => syncNow('manual').catch(() => undefined)} disabled={!token || !s.enabled || status.state === 'syncing'}>
            <RefreshCw className={cn(status.state === 'syncing' && 'animate-spin')} />立即同步
          </Button>
        </div>
        {test ? (
          <div className={cn('flex items-start gap-2 rounded-2xl p-3 text-sm', test.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600')}>
            {test.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0" /> : <CircleX className="mt-0.5 size-4 shrink-0" />}{test.text}
          </div>
        ) : null}
        <div className="text-xs text-muted-foreground">
          状态：{status.state === 'syncing' ? '同步中…' : status.text || '还没有同步过'}{status.at ? ` · ${fmtTime(status.at)}` : ''}
        </div>
      </Card>
      <Card className="p-5 text-xs leading-relaxed text-muted-foreground">
        <b className="text-foreground">说明：</b>同一个场景在两台设备上都改过时，以更新时间较新的为准。素材按内容去重，相同的图片只上传一次。GitHub 单个文件不能超过 100 MB，单次同步的视频和模型建议控制在 50 MB 以内。
      </Card>
    </div>
  );
}
