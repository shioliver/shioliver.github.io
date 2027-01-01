/* 编辑器状态（Zustand）：当前场景草稿、选中、工具、撤销/重做 */
import { create } from 'zustand';
import type { Asset, LangKey, Scene, SceneObject, SceneSettings, SceneTarget, Spot } from '@/types/scene';
import { newId, normalizeObject } from '@/features/scene/normalize';

export type TransformTool = 'translate' | 'rotate' | 'scale';
export type LeftTab = 'images' | 'mine' | 'labels' | 'narration' | 'target';

const snapOf = (s: Scene) => JSON.stringify({ objects: s.objects, narration: s.narration, settings: s.settings, target: s.target });
type UiKeys = 'tool' | 'space' | 'playing' | 'lang' | 'leftTab' | 'showGrid' | 'showPoster' | 'lockScale' | 'snap';
export interface HistoryMeta { label: string; at: number }

export interface EditorState {
  scene: Scene | null;
  selectedId: string | null;
  /** 多选（包含 selectedId） */
  selectedIds: string[];
  snap: boolean;
  /** 模型的动画片段名（编辑器加载模型后记录） */
  modelClips: Record<string, string[]>;
  /** 对话编辑刚改过（或准备改）的物体，画面上会高亮 */
  flashIds: string[];
  setFlash: (ids: string[]) => void;
  pastMeta: HistoryMeta[];
  futureMeta: HistoryMeta[];
  selectedSpotId: string | null;
  tool: TransformTool;
  space: 'local' | 'world';
  playing: boolean;
  lang: LangKey;
  leftTab: LeftTab;
  showGrid: boolean;
  showPoster: boolean;
  lockScale: boolean;
  past: string[];
  future: string[];
  base: string;
  /** 每次修改 +1；与 savedRev 不同 = 有未保存修改 */
  rev: number;
  savedRev: number;
  savedAt: string | null;
  load: (scene: Scene) => void;
  /** 整体替换场景（Agent 修改后调用，计入撤销历史） */
  replaceScene: (scene: Scene) => void;
  commit: () => void;
  undo: () => void;
  redo: () => void;
  markSaved: (at: string, rev: number) => void;
  set: (p: Partial<Pick<EditorState, UiKeys>>) => void;
  /** additive = 按住 Shift / Ctrl 多选 */
  select: (id: string | null, additive?: boolean) => void;
  setSelection: (ids: string[]) => void;
  removeSelected: () => void;
  duplicateSelected: () => void;
  patchObjects: (ids: string[], fn: (o: SceneObject) => Partial<SceneObject>, commit?: boolean) => void;
  jumpHistory: (stepsBack: number) => void;
  selectSpot: (id: string | null) => void;
  patchObject: (id: string, patch: Partial<SceneObject>, commit?: boolean) => void;
  addObject: (o: Partial<SceneObject>) => SceneObject | null;
  removeObject: (id: string) => void;
  duplicateObject: (id: string) => void;
  moveObject: (fromId: string, toId: string) => void;
  patchSpot: (id: string, patch: Partial<Spot>, commit?: boolean) => void;
  addSpot: () => string;
  removeSpot: (id: string) => void;
  patchSettings: (p: Partial<SceneSettings>) => void;
  patchTarget: (p: Partial<SceneTarget>) => void;
  setIntro: (id: string) => void;
  addAsset: (a: Asset) => void;
  removeAsset: (id: string) => void;
}

export const useEditorStore = create<EditorState>()((set, get) => {
  const mutate = (fn: (s: Scene) => Scene, commit = true) => {
    const s = get().scene;
    if (!s) return;
    set({ scene: fn(s) });
    if (commit) get().commit();
  };
  const applySnap = (scene: Scene, snap: string): Scene => ({ ...scene, ...(JSON.parse(snap) as Partial<Scene>) });
  const fixSelection = () => {
    const { scene, selectedId, selectedIds } = get();
    const ids = selectedIds.filter((id) => scene?.objects.some((o) => o.id === id));
    const sid = selectedId && scene?.objects.some((o) => o.id === selectedId) ? selectedId : ids[ids.length - 1] ?? null;
    set({ selectedId: sid, selectedIds: sid && !ids.includes(sid) ? [...ids, sid] : ids });
  };
  return {
    scene: null, selectedId: null, selectedIds: [], snap: true, modelClips: {}, flashIds: [], setFlash: (ids) => set({ flashIds: ids }), pastMeta: [], futureMeta: [], selectedSpotId: null, tool: 'translate', space: 'world', playing: false, lang: 'zh',
    leftTab: 'images', showGrid: true, showPoster: true, lockScale: true,
    past: [], future: [], base: '', rev: 0, savedRev: 0, savedAt: null,

    load: (scene) =>
      set({ scene, base: snapOf(scene), past: [], future: [], pastMeta: [], futureMeta: [], rev: 0, savedRev: 0, savedAt: scene.updatedAt, selectedId: null, selectedIds: [],
        selectedSpotId: scene.narration.spots[0]?.id ?? null, playing: false }),
    replaceScene: (next) => {
      const s = get().scene;
      if (!s) return;
      set({ scene: { ...next, id: s.id, slug: s.slug, status: s.status, publishedAt: s.publishedAt, publishedVersion: s.publishedVersion } });
      get().commit();
      fixSelection();
    },
    commit: () => {
      const { scene, base, past, rev } = get();
      if (!scene) return;
      const snap = snapOf(scene);
      if (snap === base) return;
      const meta: HistoryMeta = { label: describeChange(base, snap), at: Date.now() };
      set({ past: [...past.slice(-79), base], pastMeta: [...get().pastMeta.slice(-79), meta], future: [], futureMeta: [], base: snap, rev: rev + 1 });
    },
    undo: () => {
      const { scene, past, future, base, rev } = get();
      if (!scene || !past.length) return;
      const prev = past[past.length - 1];
      const pm = get().pastMeta;
      set({ scene: applySnap(scene, prev), past: past.slice(0, -1), future: [...future, base], base: prev, rev: rev + 1, pastMeta: pm.slice(0, -1), futureMeta: [...get().futureMeta, pm[pm.length - 1] || { label: '修改', at: Date.now() }] });
      fixSelection();
    },
    redo: () => {
      const { scene, past, future, base, rev } = get();
      if (!scene || !future.length) return;
      const next = future[future.length - 1];
      const fm = get().futureMeta;
      set({ scene: applySnap(scene, next), future: future.slice(0, -1), past: [...past, base], base: next, rev: rev + 1, futureMeta: fm.slice(0, -1), pastMeta: [...get().pastMeta, fm[fm.length - 1] || { label: '修改', at: Date.now() }] });
      fixSelection();
    },
    markSaved: (at, rev) => set((st) => ({ savedRev: Math.max(st.savedRev, rev), savedAt: at })),
    set: (p) => set(p),
    select: (id, additive = false) => {
      if (!id) return set({ selectedId: null, selectedIds: [] });
      if (!additive) return set({ selectedId: id, selectedIds: [id] });
      const cur = get().selectedIds;
      const ids = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      set({ selectedIds: ids, selectedId: ids.includes(id) ? id : ids[ids.length - 1] ?? null });
    },
    setSelection: (ids) => set({ selectedIds: ids, selectedId: ids[ids.length - 1] ?? null }),
    removeSelected: () => {
      const ids = new Set(get().selectedIds.length ? get().selectedIds : get().selectedId ? [get().selectedId!] : []);
      if (!ids.size) return;
      mutate((s) => ({
        ...s,
        objects: s.objects
          .filter((o) => !ids.has(o.id))
          .map((o) => ({ ...o, click: { ...o.click, targets: o.click.targets.filter((t) => !ids.has(t)) }, events: o.events.map((e) => ({ ...e, do: { ...e.do, targets: e.do.targets.filter((t) => !ids.has(t)) } })) })),
      }));
      set({ selectedId: null, selectedIds: [] });
    },
    duplicateSelected: () => {
      const s = get().scene;
      const ids = get().selectedIds.length ? get().selectedIds : get().selectedId ? [get().selectedId!] : [];
      if (!s || !ids.length) return;
      const copies = ids.map((id) => s.objects.find((o) => o.id === id)).filter((o): o is SceneObject => !!o).map((d) => {
        const c: SceneObject = JSON.parse(JSON.stringify(d));
        c.id = newId(d.type === 'label' ? 'lb' : 'obj');
        c.name = d.name + ' 副本';
        c.locked = false;
        c.position = [Math.round((d.position[0] + 0.06) * 1000) / 1000, Math.round((d.position[1] - 0.06) * 1000) / 1000, d.position[2]];
        return c;
      });
      mutate((sc) => ({ ...sc, objects: [...sc.objects, ...copies] }));
      set({ selectedIds: copies.map((c) => c.id), selectedId: copies[copies.length - 1].id });
    },
    patchObjects: (ids, fn, commit = true) => {
      const set2 = new Set(ids);
      mutate((s) => ({ ...s, objects: s.objects.map((o) => (set2.has(o.id) ? { ...o, ...fn(o) } : o)) }), commit);
    },
    jumpHistory: (n) => {
      for (let i = 0; i < n; i++) get().undo();
    },
    selectSpot: (id) => set({ selectedSpotId: id }),

    patchObject: (id, patch, commit = true) =>
      mutate((s) => ({ ...s, objects: s.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)) }), commit),
    addObject: (o) => {
      const s = get().scene;
      if (!s) return null;
      const d = normalizeObject(o);
      mutate((sc) => ({ ...sc, objects: [...sc.objects, d] }));
      set({ selectedId: d.id, selectedIds: [d.id] });
      return d;
    },
    removeObject: (id) => {
      set({ selectedIds: get().selectedIds.filter((x) => x !== id) });
      mutate((s) => ({
        ...s,
        objects: s.objects.filter((o) => o.id !== id).map((o) => (o.click.targets.includes(id) ? { ...o, click: { ...o.click, targets: o.click.targets.filter((t) => t !== id) } } : o)),
      }));
      if (get().selectedId === id) set({ selectedId: null });
    },
    duplicateObject: (id) => {
      const d = get().scene?.objects.find((o) => o.id === id);
      if (!d) return;
      const c: SceneObject = JSON.parse(JSON.stringify(d));
      c.id = newId(d.type === 'label' ? 'lb' : 'img');
      c.name = d.name + ' 副本';
      c.position = [Math.round((d.position[0] + 0.06) * 1000) / 1000, Math.round((d.position[1] - 0.06) * 1000) / 1000, d.position[2]];
      get().addObject(c);
    },
    moveObject: (fromId, toId) =>
      mutate((s) => {
        const arr = [...s.objects];
        const a = arr.findIndex((o) => o.id === fromId), b = arr.findIndex((o) => o.id === toId);
        if (a < 0 || b < 0) return s;
        const [m] = arr.splice(a, 1);
        arr.splice(b, 0, m);
        return { ...s, objects: arr };
      }),

    patchSpot: (id, patch, commit = true) =>
      mutate((s) => ({ ...s, narration: { ...s.narration, spots: s.narration.spots.map((p) => (p.id === id ? { ...p, ...patch } : p)) } }), commit),
    addSpot: () => {
      const id = newId('sp');
      mutate((s) => ({ ...s, narration: { ...s.narration, spots: [...s.narration.spots, { id, icon: '📍', color: '#1f6bff', name: { zh: '新讲解' }, text: {} }] } }));
      set({ selectedSpotId: id });
      return id;
    },
    removeSpot: (id) => {
      mutate((s) => ({
        ...s,
        narration: { intro: s.narration.intro === id ? '' : s.narration.intro, spots: s.narration.spots.filter((p) => p.id !== id) },
        objects: s.objects.map((o) => (o.click.spot === id ? { ...o, click: { ...o.click, spot: '' } } : o)),
      }));
      set({ selectedSpotId: get().scene?.narration.spots[0]?.id ?? null });
    },
    patchSettings: (p) => mutate((s) => ({ ...s, settings: { ...s.settings, ...p } })),
    patchTarget: (p) => mutate((s) => ({ ...s, target: { ...s.target, ...p } })),
    setIntro: (id) => mutate((s) => ({ ...s, narration: { ...s.narration, intro: id } })),
    addAsset: (a) => {
      mutate((s) => ({ ...s, assets: { ...s.assets, [a.id]: a } }), false);
      set((st) => ({ rev: st.rev + 1 }));
    },
    removeAsset: (id) => {
      mutate((s) => {
        const assets = { ...s.assets };
        delete assets[id];
        return { ...s, assets };
      }, false);
      set((st) => ({ rev: st.rev + 1 }));
    },
  };
});

export const selectedObject = (s: EditorState) => s.scene?.objects.find((o) => o.id === s.selectedId) ?? null;

/** 比较两次快照，生成一句历史说明，例如「移动「村史馆」」「新增「吉祥物」」 */
function describeChange(prevSnap: string, nextSnap: string): string {
  try {
    const a = JSON.parse(prevSnap) as Pick<Scene, 'objects' | 'narration' | 'settings' | 'target'>;
    const b = JSON.parse(nextSnap) as Pick<Scene, 'objects' | 'narration' | 'settings' | 'target'>;
    const ma = new Map(a.objects.map((o) => [o.id, o])), mb = new Map(b.objects.map((o) => [o.id, o]));
    const added = b.objects.filter((o) => !ma.has(o.id)), removed = a.objects.filter((o) => !mb.has(o.id));
    const names = (l: SceneObject[]) => l.slice(0, 2).map((o) => `「${o.name}」`).join('') + (l.length > 2 ? ` 等 ${l.length} 个` : '');
    if (added.length) return `新增${names(added)}`;
    if (removed.length) return `删除${names(removed)}`;
    const changed = b.objects.filter((o) => JSON.stringify(o) !== JSON.stringify(ma.get(o.id)));
    if (changed.length) {
      const o = changed[0], p = ma.get(o.id)!;
      const what = JSON.stringify(o.position) !== JSON.stringify(p.position) ? '移动'
        : JSON.stringify(o.rotation) !== JSON.stringify(p.rotation) ? '旋转'
        : JSON.stringify(o.scale) !== JSON.stringify(p.scale) ? '缩放'
        : JSON.stringify(o.anim) !== JSON.stringify(p.anim) || JSON.stringify(o.keyframes) !== JSON.stringify(p.keyframes) ? '修改动画'
        : JSON.stringify(o.click) !== JSON.stringify(p.click) || JSON.stringify(o.events) !== JSON.stringify(p.events) ? '修改事件'
        : o.locked !== p.locked ? (o.locked ? '锁定' : '解锁')
        : o.hidden !== p.hidden ? (o.hidden ? '隐藏' : '显示')
        : o.group !== p.group ? '调整分组'
        : o.name !== p.name ? '重命名' : '修改';
      return changed.length > 1 ? `${what} ${changed.length} 个物体` : `${what}「${o.name}」`;
    }
    if (a.objects.map((o) => o.id).join() !== b.objects.map((o) => o.id).join()) return '调整图层顺序';
    if (JSON.stringify(a.narration) !== JSON.stringify(b.narration)) return '修改讲解';
    if (JSON.stringify(a.target) !== JSON.stringify(b.target)) return '更换识别图';
    if (JSON.stringify(a.settings) !== JSON.stringify(b.settings)) return '修改作品设置';
  } catch {
    /* 解析失败就用通用说明 */
  }
  return '修改';
}
