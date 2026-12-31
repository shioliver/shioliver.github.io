/* =====================================================================
   场景运行时：把 Scene 数据变成 three.js 物体。
   编辑器（mode=edit）和手机导览页（mode=play）共用这一份代码，
   所以编辑器里的摆放 = 扫码后看到的效果。
   ===================================================================== */
import * as THREE from 'three';
import type { LangKey, Scene, SceneObject, Spot } from '@/types/scene';

export const DEG = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const easeOutBack = (x: number) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

export interface TapPoint { x: number; y: number }
export interface RuntimeOptions {
  mode: 'edit' | 'play';
  getLang?: () => LangKey;
  onAction?: (def: SceneObject, at?: TapPoint) => void;
}
interface Item {
  def: SceneObject;
  g: THREE.Group;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  aspect: number;
  key: string;
  shown: boolean;
  startAt: number;
  ownMap: boolean;
}

export const findSpot = (scene: Scene, id?: string): Spot | undefined => (id ? scene.narration.spots.find((s) => s.id === id) : undefined);
export const isInteractive = (d: SceneObject) => d.click.action !== 'none' || !!d.click.spot;

export function objectLabel(scene: Scene, d: SceneObject, lang: LangKey) {
  const sp = findSpot(scene, d.click.spot);
  const text = d.text[lang] || (sp && (sp.name[lang] || sp.name.zh)) || d.text.zh || d.name;
  return { text, icon: d.icon || sp?.icon || '📍', color: d.color || sp?.color || '#1f6bff' };
}

const FONT = '-apple-system,"PingFang SC","Microsoft YaHei","Hiragino Sans","Noto Sans","Segoe UI","Geeza Pro","Noto Naskh Arabic",sans-serif';
export function labelCanvas(text: string, icon: string, color: string, active: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const F = 44;
  g.font = `800 ${F}px ${FONT}`;
  const tw = Math.min(900, g.measureText(text).width);
  const bh = 84, r = bh / 2, W = Math.ceil(tw + bh + 44), H = bh + 42;
  c.width = W;
  c.height = H;
  const x0 = 6, y0 = 6, w = W - 12;
  g.shadowColor = 'rgba(15,23,42,.25)';
  g.shadowBlur = 12;
  g.shadowOffsetY = 4;
  g.beginPath();
  g.moveTo(x0 + r, y0);
  g.lineTo(x0 + w - r, y0);
  g.arc(x0 + w - r, y0 + r, r, -Math.PI / 2, Math.PI / 2);
  g.lineTo(x0 + r, y0 + bh);
  g.arc(x0 + r, y0 + r, r, Math.PI / 2, -Math.PI / 2);
  g.closePath();
  g.fillStyle = active ? color : 'rgba(255,255,255,.96)';
  g.fill();
  g.shadowColor = 'transparent';
  g.lineWidth = 5;
  g.strokeStyle = color;
  g.stroke();
  g.beginPath();
  g.moveTo(W / 2 - 13, y0 + bh);
  g.lineTo(W / 2 + 13, y0 + bh);
  g.lineTo(W / 2, H - 4);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.beginPath();
  g.arc(x0 + r, y0 + r, r - 10, 0, Math.PI * 2);
  g.fillStyle = active ? '#fff' : color;
  g.fill();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${F - 10}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.fillStyle = '#000';
  g.fillText(icon || '📍', x0 + r, y0 + r + 2);
  g.font = `800 ${F}px ${FONT}`;
  g.fillStyle = active ? '#fff' : '#0f172a';
  g.fillText(text, (x0 + bh + 4 + W - 20) / 2, y0 + r + 2, tw + 4);
  return c;
}

export function createRuntime(initial: Scene, opts: RuntimeOptions) {
  let scene = initial;
  const getLang = opts.getLang ?? (() => 'zh' as LangKey);
  const root = new THREE.Group();
  root.name = 'sceneRoot';
  const items = new Map<string, Item>();
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  const cache = new Map<string, { t: THREE.Texture | null; cbs: ((t: THREE.Texture) => void)[] }>();
  const geo = new THREE.PlaneGeometry(1, 1);
  const Z = new THREE.Vector3(0, 0, 1);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qz = new THREE.Quaternion();
  let t0 = performance.now();
  let playing = opts.mode === 'play';
  let activeId = '';

  function tex(url: string, cb: (t: THREE.Texture) => void) {
    if (!url) return;
    let e = cache.get(url);
    if (!e) {
      const entry = { t: null as THREE.Texture | null, cbs: [] as ((t: THREE.Texture) => void)[] };
      cache.set(url, entry);
      e = entry;
      loader.load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        entry.t = t;
        entry.cbs.forEach((f) => f(t));
        entry.cbs = [];
      });
    }
    if (e.t) cb(e.t);
    else e.cbs.push(cb);
  }
  function setAspect(it: Item, r: number) {
    it.aspect = r || 1;
    it.mesh.scale.set(1, it.aspect, 1);
  }
  function content(it: Item) {
    const d = it.def;
    if (d.type === 'label') {
      const L = objectLabel(scene, d, getLang());
      const act = activeId === d.id;
      const key = `${L.text}|${L.icon}|${L.color}|${act}`;
      if (key === it.key) return;
      it.key = key;
      const c = labelCanvas(L.text, L.icon, L.color, act);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = 4;
      if (it.mat.map && it.ownMap) it.mat.map.dispose();
      it.mat.map = tx;
      it.ownMap = true;
      it.mat.depthTest = false;
      it.mesh.renderOrder = 10;
      it.mat.color.set(0xffffff);
      it.mat.needsUpdate = true;
      setAspect(it, c.height / c.width);
      return;
    }
    const aid = d.asset;
    const a = scene.assets[aid];
    it.mesh.renderOrder = 0;
    it.mat.depthTest = true;
    if (!a) {
      it.mat.map = null;
      it.mat.color.set(0xcbd5e1);
      it.mat.needsUpdate = true;
      return;
    }
    if (it.key === a.src) return;
    it.key = a.src;
    it.mat.color.set(0xffffff);
    if (a.w && a.h) setAspect(it, a.h / a.w);
    tex(a.src, (t) => {
      if (it.def.asset !== aid || items.get(d.id) !== it) return;
      if (it.ownMap && it.mat.map) it.mat.map.dispose();
      it.mat.map = t;
      it.ownMap = false;
      it.mat.needsUpdate = true;
      const im = t.image as HTMLImageElement | undefined;
      if (im && im.width) setAspect(it, im.height / im.width);
    });
  }
  function base(it: Item) {
    const d = it.def;
    it.g.position.set(d.position[0], d.position[1], d.position[2]);
    it.g.rotation.set(d.rotation[0] * DEG, d.rotation[1] * DEG, d.rotation[2] * DEG);
    it.g.scale.set(d.scale[0] || 1e-3, d.scale[1] || 1e-3, d.scale[2] || 1e-3);
  }
  function build(def: SceneObject) {
    const g = new THREE.Group();
    g.name = def.id;
    g.userData.id = def.id;
    const mat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, alphaTest: 0.02 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.id = def.id;
    g.add(mesh);
    const it: Item = { def, g, mesh, mat, aspect: 1, key: '', shown: def.visible !== false, startAt: 0, ownMap: false };
    items.set(def.id, it);
    root.add(g);
    content(it);
    base(it);
    return it;
  }
  function face(it: Item, cam: THREE.Camera, rz: number) {
    if (!it.g.parent) return;
    it.g.parent.getWorldQuaternion(qa);
    cam.getWorldQuaternion(qb);
    it.g.quaternion.copy(qa.invert().multiply(qb));
    if (rz) {
      qz.setFromAxisAngle(Z, rz);
      it.g.quaternion.multiply(qz);
    }
  }
  function update(now: number, cam?: THREE.Camera) {
    const t = (now - t0) / 1000;
    items.forEach((it) => {
      const d = it.def, A = d.anim;
      if (!playing) {
        it.g.visible = true;
        it.mat.opacity = (d.opacity ?? 1) * (d.visible === false ? 0.35 : 1);
        if (d.billboard && cam) face(it, cam, 0);
        return;
      }
      if (!it.shown) {
        it.g.visible = false;
        return;
      }
      const local = t - it.startAt - (A.delay || 0);
      const hasEnter = A.enter && A.enter !== 'none';
      if (hasEnter && local < 0) {
        it.g.visible = false;
        return;
      }
      it.g.visible = true;
      base(it);
      const p = hasEnter ? clamp(local / Math.max(0.05, A.duration || 0.6), 0, 1) : 1;
      let op = 1, s = 1, dz = 0, rz = 0;
      switch (hasEnter ? A.enter : 'none') {
        case 'fade': op = easeOut(p); break;
        case 'pop': s = Math.max(0.001, easeOutBack(p)); op = clamp(p * 3, 0, 1); break;
        case 'rise': dz = -(1 - easeOut(p)) * 0.25; op = clamp(p * 2, 0, 1); break;
        case 'drop': dz = (1 - easeOut(p)) * 0.35; op = clamp(p * 2, 0, 1); break;
        case 'spin': rz = (1 - easeOut(p)) * -Math.PI * 1.2; s = 0.3 + 0.7 * easeOutBack(p); op = clamp(p * 2.5, 0, 1); break;
        case 'unfold': it.g.rotation.x = d.rotation[0] * DEG * easeOutBack(p); op = clamp(p * 3, 0, 1); break;
        default: break;
      }
      const lt = Math.max(0, local), sp = A.speed || 1, am = A.amp ?? 1;
      switch (A.loop) {
        case 'bob': dz += Math.sin(lt * 2.2 * sp) * 0.015 * am; break;
        case 'spin': rz += lt * 1.2 * sp; break;
        case 'pulse': s *= 1 + Math.sin(lt * 3 * sp) * 0.05 * am; break;
        case 'sway': rz += Math.sin(lt * 2 * sp) * 0.12 * am; break;
        default: break;
      }
      it.g.position.z += dz;
      if (s !== 1) it.g.scale.multiplyScalar(s);
      if (d.billboard && cam) face(it, cam, rz);
      else if (rz) {
        qz.setFromAxisAngle(Z, rz);
        it.g.quaternion.premultiply(qz);
      }
      it.mat.opacity = (d.opacity ?? 1) * op;
    });
  }
  function start() {
    t0 = performance.now();
    playing = true;
    items.forEach((it) => {
      it.shown = it.def.visible !== false;
      it.startAt = 0;
    });
  }
  function stop() {
    playing = false;
    items.forEach((it) => {
      base(it);
      it.g.visible = true;
    });
  }
  function setShown(id: string, v: boolean) {
    const it = items.get(id);
    if (!it) return;
    it.shown = v;
    if (v) it.startAt = (performance.now() - t0) / 1000;
  }
  function pick(ray: THREE.Raycaster, all = false): SceneObject | null {
    const ms: THREE.Object3D[] = [];
    items.forEach((it) => {
      if (all || (it.g.visible && it.shown)) ms.push(it.mesh);
    });
    const hits = ray.intersectObjects(ms, false);
    if (!hits.length) return null;
    if (all) return items.get(String(hits[0].object.userData.id))?.def ?? null;
    const h = hits.find((x) => {
      const it = items.get(String(x.object.userData.id));
      return !!it && isInteractive(it.def);
    });
    return h ? items.get(String(h.object.userData.id))?.def ?? null : null;
  }
  function trigger(def: SceneObject, at?: TapPoint) {
    const c = def.click;
    if (c.action === 'show' || c.action === 'hide' || c.action === 'toggle') {
      c.targets.forEach((id) => {
        const it = items.get(id);
        if (it) setShown(id, c.action === 'show' ? true : c.action === 'hide' ? false : !it.shown);
      });
    }
    opts.onAction?.(def, at);
  }
  function remove(id: string) {
    const it = items.get(id);
    if (!it) return;
    root.remove(it.g);
    if (it.ownMap && it.mat.map) it.mat.map.dispose();
    it.mat.dispose();
    items.delete(id);
  }
  /** 增量同步：只更新变化过的物体 */
  function sync(next: Scene) {
    scene = next;
    const ids = new Set(next.objects.map((o) => o.id));
    [...items.keys()].forEach((id) => {
      if (!ids.has(id)) remove(id);
    });
    next.objects.forEach((d) => {
      const it = items.get(d.id);
      if (!it) build(d);
      else if (it.def !== d) {
        const assetChanged = it.def.asset !== d.asset || it.def.type !== d.type;
        it.def = d;
        if (assetChanged) it.key = '';
        if (d.type === 'label') it.key = '';
        content(it);
        if (!playing) base(it);
      }
    });
    items.forEach((it) => {
      if (it.def.type === 'label') content(it);
    });
  }
  function refreshLabels() {
    items.forEach((it) => {
      if (it.def.type === 'label') {
        it.key = '';
        content(it);
      }
    });
  }
  function setActive(id: string) {
    activeId = id || '';
    items.forEach((it) => {
      if (it.def.type === 'label') content(it);
    });
  }
  function dispose() {
    [...items.keys()].forEach(remove);
    cache.forEach((e) => e.t?.dispose());
    cache.clear();
    geo.dispose();
  }
  scene.objects.forEach(build);
  return {
    root,
    update,
    start,
    stop,
    pick,
    trigger,
    setShown,
    sync,
    refreshLabels,
    setActive,
    dispose,
    isPlaying: () => playing,
    itemOf: (id: string) => items.get(id),
  };
}
export type SceneRuntime = ReturnType<typeof createRuntime>;
