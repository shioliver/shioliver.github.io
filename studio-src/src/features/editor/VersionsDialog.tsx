/* 版本历史：查看每次发布的内容，和当前草稿对比，一键恢复（恢复后可以撤销） */
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { History, RotateCcw } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useEditorStore } from '@/stores/editor';
import { diffScenes, listVersions, type VersionItem } from '@/lib/versions';
import { fmtTime } from '@/lib/utils';
import { askConfirm } from '@/components/AskDialog';

function Diff({ v }: { v: VersionItem }) {
  const cur = useEditorStore((s) => s.scene)!;
  const d = diffScenes(cur, v.scene);
  const parts: string[] = [];
  if (d.added.length) parts.push(`当前多了 ${d.added.length} 个：${d.added.slice(0, 3).join('、')}${d.added.length > 3 ? '…' : ''}`);
  if (d.removed.length) parts.push(`当前少了 ${d.removed.length} 个：${d.removed.slice(0, 3).join('、')}${d.removed.length > 3 ? '…' : ''}`);
  if (d.changed.length) parts.push(`改过 ${d.changed.length} 个：${d.changed.slice(0, 3).join('、')}${d.changed.length > 3 ? '…' : ''}`);
  if (d.narration) parts.push('讲解有改动');
  if (d.target) parts.push('识别图换过');
  if (d.settings) parts.push('作品设置有改动');
  return <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{parts.length ? `和当前草稿相比：${parts.join('；')}` : '和当前草稿一样'}</p>;
}

export function VersionsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const scene = useEditorStore((s) => s.scene);
  const q = useQuery({ queryKey: ['versions', scene?.id], queryFn: () => listVersions(scene!.id), enabled: !!scene && open });
  const list = q.data ?? [];
  async function restore(v: VersionItem) {
    if (!(await askConfirm({ title: `把草稿恢复成 v${v.version}？`, desc: '恢复后可以用撤销（Ctrl+Z）退回来。恢复的只是草稿，要重新发布手机上才会变。', ok: '恢复' }))) return;
    useEditorStore.getState().replaceScene(v.scene);
    toast.success(`已恢复到 v${v.version}，确认没问题后点「发布」`);
    onOpenChange(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="版本历史" description="每次发布都会保存一个版本（最多保留 15 个）">
        <div className="scrollbar-thin max-h-[56vh] space-y-2 overflow-y-auto">
          {list.map((v, i) => (
            <div key={v.version} className="rounded-2xl border border-input bg-white p-3">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-primary px-1.5 py-0.5 text-[11px] font-bold text-white">v{v.version}</span>
                {i === 0 ? <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-600">线上版本</span> : null}
                <span className="text-xs text-muted-foreground">{fmtTime(v.at)} · {v.objects} 个物体</span>
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => restore(v)}><RotateCcw />恢复</Button>
              </div>
              <div className="mt-1 text-sm">{v.note || <span className="text-muted-foreground">（没有填写更新说明）</span>}</div>
              <Diff v={v} />
            </div>
          ))}
          {!q.isLoading && !list.length ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
              <History className="size-6" />还没有发布过，发布一次就会出现第一个版本
            </div>
          ) : null}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">版本保存在这台设备上。在其他设备上发布的版本要在那台设备上查看。</p>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>关闭</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
