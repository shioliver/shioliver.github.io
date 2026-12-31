/* 编辑器状态（Zustand）：当前场景草稿、选中、工具、撤销/重做 */
import { create } from 'zustand';
import type { Asset, LangKey, Scene, SceneObject, SceneSettings, SceneTarget, Spot } from '@/types/scene';
import { newId, normalizeObject } from '@/features/scene/normalize';

export type TransformTool = 'translate' | 'rotate' | 'scale';
export type LeftTab = 'images' | 'labels' | 'narration' | 'target';

const snapOf = (s: Scene) => JSON.stringify({ objects: s.objects, narration: s.narration, settings: s.settings, target: s.target });
type UiKeys = 'tool' | 'space' | 'playing' | 'lang' | 'leftTab' | 'showGrid' | 'showPoster' | 'lockScale';

export interface EditorState {
  scene: Scene | null;
  selectedId: string | null;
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
  select: (id: string | null) => void;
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
    const { scene, selectedId } = get();
    if (selectedId && !scene?.objects.some((o) => o.id === selectedId)) set({ selectedId: null });
  };
  return {
    scene: null, selectedId: null, selectedSpotId: null, tool: 'translate', space: 'world', playing: false, lang: 'zh',
    leftTab: 'images', showGrid: true, showPoster: true, lockScale: true,
    past: [], future: [], base: '', rev: 0, savedRev: 0, savedAt: null,

    load: (scene) =>
      set({ scene, base: snapOf(scene), past: [], future: [], rev: 0, savedRev: 0, savedAt: scene.updatedAt, selectedId: null,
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
      set({ past: [...past.slice(-79), base], future: [], base: snap, rev: rev + 1 });
    },
    undo: () => {
      const { scene, past, future, base, rev } = get();
      if (!scene || !past.length) return;
      const prev = past[past.length - 1];
      set({ scene: applySnap(scene, prev), past: past.slice(0, -1), future: [...future, base], base: prev, rev: rev + 1 });
      fixSelection();
    },
    redo: () => {
      const { scene, past, future, base, rev } = get();
      if (!scene || !future.length) return;
      const next = future[future.length - 1];
      set({ scene: applySnap(scene, next), future: future.slice(0, -1), past: [...past, base], base: next, rev: rev + 1 });
      fixSelection();
    },
    markSaved: (at, rev) => set((st) => ({ savedRev: Math.max(st.savedRev, rev), savedAt: at })),
    set: (p) => set(p),
    select: (id) => set({ selectedId: id }),
    selectSpot: (id) => set({ selectedSpotId: id }),

    patchObject: (id, patch, commit = true) =>
      mutate((s) => ({ ...s, objects: s.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)) }), commit),
    addObject: (o) => {
      const s = get().scene;
      if (!s) return null;
      const d = normalizeObject(o);
      mutate((sc) => ({ ...sc, objects: [...sc.objects, d] }));
      set({ selectedId: d.id });
      return d;
    },
    removeObject: (id) => {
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
