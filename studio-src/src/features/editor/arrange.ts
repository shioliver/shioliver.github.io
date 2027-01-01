/* 多选物体：对齐、分布、分组、锁定、隐藏 */
import { useEditorStore } from '@/stores/editor';
import type { SceneObject } from '@/types/scene';

const r3 = (v: number) => Math.round(v * 1000) / 1000;
export type AlignKind = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';

function selected(): SceneObject[] {
  const st = useEditorStore.getState();
  const ids = st.selectedIds.length ? st.selectedIds : st.selectedId ? [st.selectedId] : [];
  return (st.scene?.objects || []).filter((o) => ids.includes(o.id));
}
/** 物体在海报平面上的大致宽高（x 方向 / y 方向） */
function size(o: SceneObject): [number, number] {
  const st = useEditorStore.getState();
  const a = st.scene?.assets[o.asset];
  const asp = o.type === 'label' ? 0.32 : a && a.w ? a.h / a.w : 1;
  const standing = Math.abs(Math.abs(o.rotation[0]) - 90) < 30;
  return [o.scale[0], standing ? 0.02 : o.scale[1] * asp];
}

export function align(kind: AlignKind) {
  const list = selected().filter((o) => !o.locked);
  if (list.length < 2) return;
  const lo = (i: 0 | 1, o: SceneObject) => o.position[i] - size(o)[i] / 2;
  const hi = (i: 0 | 1, o: SceneObject) => o.position[i] + size(o)[i] / 2;
  const axis: 0 | 1 = kind === 'left' || kind === 'hcenter' || kind === 'right' ? 0 : 1;
  const minL = Math.min(...list.map((o) => lo(axis, o))), maxH = Math.max(...list.map((o) => hi(axis, o)));
  const mid = (minL + maxH) / 2;
  useEditorStore.getState().patchObjects(list.map((o) => o.id), (o) => {
    const p = [...o.position] as SceneObject['position'];
    const half = size(o)[axis] / 2;
    if (kind === 'left' || kind === 'bottom') p[axis] = r3(minL + half);
    else if (kind === 'right' || kind === 'top') p[axis] = r3(maxH - half);
    else p[axis] = r3(mid);
    return { position: p };
  });
}

export function distribute(axis: 0 | 1) {
  const list = selected().filter((o) => !o.locked).sort((a, b) => a.position[axis] - b.position[axis]);
  if (list.length < 3) return;
  const first = list[0].position[axis], last = list[list.length - 1].position[axis];
  const step = (last - first) / (list.length - 1);
  const pos = new Map(list.map((o, i) => [o.id, r3(first + step * i)]));
  useEditorStore.getState().patchObjects(list.map((o) => o.id), (o) => {
    const p = [...o.position] as SceneObject['position'];
    p[axis] = pos.get(o.id)!;
    return { position: p };
  });
}

export function groupSelected(name?: string) {
  const list = selected();
  if (list.length < 1) return '';
  const st = useEditorStore.getState();
  const used = new Set((st.scene?.objects || []).map((o) => o.group).filter(Boolean));
  let n = 1;
  while (used.has(`分组 ${n}`)) n++;
  const g = (name || '').trim() || `分组 ${n}`;
  st.patchObjects(list.map((o) => o.id), () => ({ group: g }));
  return g;
}
export function ungroup(group: string) {
  const st = useEditorStore.getState();
  const ids = (st.scene?.objects || []).filter((o) => o.group === group).map((o) => o.id);
  st.patchObjects(ids, () => ({ group: '' }));
}
export function renameGroup(from: string, to: string) {
  const st = useEditorStore.getState();
  const ids = (st.scene?.objects || []).filter((o) => o.group === from).map((o) => o.id);
  if (to.trim()) st.patchObjects(ids, () => ({ group: to.trim() }));
}
export function setFlag(ids: string[], key: 'locked' | 'hidden', value: boolean) {
  const st = useEditorStore.getState();
  st.patchObjects(ids, () => ({ [key]: value }) as Partial<SceneObject>);
  if (value) st.setSelection(st.selectedIds.filter((id) => !ids.includes(id)));
}
export function selectGroup(group: string) {
  const st = useEditorStore.getState();
  st.setSelection((st.scene?.objects || []).filter((o) => o.group === group).map((o) => o.id));
}
