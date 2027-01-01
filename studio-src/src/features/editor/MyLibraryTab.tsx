/* 素材库里的「我的素材」标签页：所有项目共用，按文件夹筛选 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FolderOpen, Trash2 } from 'lucide-react';
import { AssetThumb } from './AssetThumb';
import { askText } from '@/components/AskDialog';
import { cn } from '@/lib/utils';
import { useEditorStore } from '@/stores/editor';
import { listLibrary, removeFromLibrary, setLibraryFolder, toSceneAsset, type LibItem } from '@/lib/library';
import { addAssetObject } from './actions';


export function MyLibraryTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['my-assets'], queryFn: listLibrary });
  const [folder, setFolder] = useState('');
  const list = q.data ?? [];
  const folders = [...new Set(list.map((x) => x.folder).filter(Boolean))];
  const shown = list.filter((x) => !folder || x.folder === folder);
  const refresh = () => qc.invalidateQueries({ queryKey: ['my-assets'] });

  function use(x: LibItem) {
    const st = useEditorStore.getState();
    const exist = Object.values(st.scene?.assets || {}).find((a) => a.hash === x.hash);
    const a = exist || toSceneAsset(x);
    if (!exist) st.addAsset(a);
    const msg = addAssetObject(a.id);
    toast.success(msg || `已放入「${x.name}」`);
  }
  return (
    <div className="space-y-3">
      <p className="text-[11px] leading-relaxed text-muted-foreground">所有项目共用。在「素材」里把鼠标移到素材上，点星标就能收藏到这里。</p>
      {folders.length ? (
        <div className="flex flex-wrap gap-1">
          {['', ...folders].map((f) => (
            <button key={f || 'all'} onClick={() => setFolder(f)} className={cn('h-7 rounded-lg px-2.5 text-[11px] font-medium', folder === f ? 'bg-primary text-white' : 'bg-muted text-slate-600')}>{f || '全部'}</button>
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {shown.map((x) => (
          <div key={x.id} onClick={() => use(x)} title={`${x.name}（点击放进场景）`} className="group relative aspect-square cursor-pointer overflow-hidden rounded-2xl bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:14px_14px] ring-1 ring-border transition hover:ring-primary">
            <AssetThumb a={x} />
            <span className="absolute inset-x-0 bottom-0 truncate bg-white/90 px-2 py-1 text-[10.5px]">{x.folder ? `${x.folder} · ` : ''}{x.name}</span>
            <div className="absolute top-1.5 right-1.5 hidden gap-1 group-hover:flex">
              <button aria-label="放进文件夹" title="放进文件夹" onClick={async (e) => { e.stopPropagation(); const f = await askText({ title: '放进文件夹', desc: '留空 = 不分类', value: x.folder, ok: '保存' }); if (f !== null) { await setLibraryFolder(x.id, f); refresh(); } }} className="grid size-6 place-items-center rounded-full bg-slate-900/60 text-white"><FolderOpen className="size-3.5" /></button>
              <button aria-label="从我的素材移除" title="从我的素材移除" onClick={async (e) => { e.stopPropagation(); await removeFromLibrary(x.id); refresh(); }} className="grid size-6 place-items-center rounded-full bg-slate-900/60 text-white"><Trash2 className="size-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
      {!q.isLoading && !shown.length ? <p className="py-6 text-center text-xs text-muted-foreground">还没有收藏的素材</p> : null}
    </div>
  );
}
