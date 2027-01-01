/* 多选时出现在画面底部上方：对齐、分布、成组、锁定、复制、删除 */
import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, Copy, FolderPlus, Lock, Trash2 } from 'lucide-react';
import { useEditorStore } from '@/stores/editor';
import { align, distribute, groupSelected, setFlag } from './arrange';
import { Dock, DockSep, IconBtn } from './controls';

export function SelectionBar() {
  const ids = useEditorStore((s) => s.selectedIds);
  const playing = useEditorStore((s) => s.playing);
  if (ids.length < 2 || playing) return null;
  const st = useEditorStore.getState;
  return (
    <div className="pointer-events-auto flex items-center gap-2">
      <span className="rounded-xl bg-ink px-3 py-2 text-xs font-medium text-white shadow-float">已选 {ids.length} 个</span>
      <Dock>
        <IconBtn label="左对齐" onClick={() => align('left')}><AlignStartVertical /></IconBtn>
        <IconBtn label="水平居中" onClick={() => align('hcenter')}><AlignCenterVertical /></IconBtn>
        <IconBtn label="右对齐" onClick={() => align('right')}><AlignEndVertical /></IconBtn>
        <DockSep />
        <IconBtn label="顶对齐" onClick={() => align('top')}><AlignStartHorizontal /></IconBtn>
        <IconBtn label="垂直居中" onClick={() => align('vcenter')}><AlignCenterHorizontal /></IconBtn>
        <IconBtn label="底对齐" onClick={() => align('bottom')}><AlignEndHorizontal /></IconBtn>
        <DockSep />
        <IconBtn label="左右等距分布（至少 3 个）" disabled={ids.length < 3} onClick={() => distribute(0)}><AlignHorizontalSpaceAround /></IconBtn>
        <IconBtn label="上下等距分布（至少 3 个）" disabled={ids.length < 3} onClick={() => distribute(1)}><AlignVerticalSpaceAround /></IconBtn>
        <DockSep />
        <IconBtn label="成组" onClick={() => groupSelected()}><FolderPlus /></IconBtn>
        <IconBtn label="锁定" onClick={() => setFlag(ids, 'locked', true)}><Lock /></IconBtn>
        <IconBtn label="复制" shortcut="Ctrl+D" onClick={() => st().duplicateSelected()}><Copy /></IconBtn>
        <IconBtn label="删除" shortcut="Delete" onClick={() => st().removeSelected()}><Trash2 /></IconBtn>
      </Dock>
    </div>
  );
}
