/* =====================================================================
   场景运行时：把 Scene 数据变成 three.js 物体。
   编辑器（mode=edit）和手机导览页（mode=play）共用这一份代码，
   所以编辑器里的摆放 = 扫码后看到的效果。
   ===================================================================== */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createGifPlayer, type GifPlayer } from './gif';
import { createEffect, effectBadge } from './effects';
import { EFFECT_LABELS } from './constants';
import type { EventTrigger, Keyframe, LangKey, ObjectClick, Scene, SceneObject, Spot, Vec3 } from '@/types/scene';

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
  /** auto = 由事件自动触发（不是游客点击） */
  onAction?: (def: SceneObject, at?: TapPoint, auto?: boolean) => void;
  /** 模型加载完后告诉编辑器有哪些动画片段 */
  onModelInfo?: (id: string, clips: string[]) => void;
}
interface Item {
  def: SceneObject;
  /** 外层：位置 / 旋转 / 缩放 */
  g: THREE.Group;
  /** 平面类物体（图片、标签、视频、GIF）用的网格 */
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial | THREE.ShaderMaterial;
  aspect: number;
  key: string;
  shown: boolean;
  startAt: number;
  ownMap: boolean;
  /** 3D 模型 */
  model?: THREE.Object3D;
  mixer?: THREE.AnimationMixer;
  video?: HTMLVideoElement;
  gif?: GifPlayer;
  fxTick?: (dt: number) => void;
  animEndFired: boolean;
  pulseUntil: number;
  /** 游客手势：绕竖直方向旋转（弧度）和缩放倍数 */
  gRot: number;
  gScale: number;
  clips?: string[];
  disposeMedia?: () => void;
}

export const findSpot = (scene: Scene, id?: string): Spot | undefined => (id ? scene.narration.spots.find((s) => s.id === id) : undefined);
export const isInteractive = (d: SceneObject) => d.click.action !== 'none' || !!d.click.spot || d.events.some((e) => e.on === 'click');
export const isPlaneType = (t: SceneObject['type']) => t !== 'model';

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

const CHROMA_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const CHROMA_FS = `uniform sampler2D map; uniform vec3 keyColor; uniform float similarity; uniform float opacity; varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  float d = distance(c.rgb, keyColor);
  float a = smoothstep(similarity, similarity + 0.12, d);
  gl_FragColor = vec4(c.rgb, c.a * a * opacity);
  #include <colorspace_fragment>
}`;
const PACK_FS = `uniform sampler2D map; uniform float opacity; uniform int mode; varying vec2 vUv;
void main() {
  vec2 cu = mode == 1 ? vec2(vUv.x * 0.5, vUv.y) : vec2(vUv.x, 0.5 + vUv.y * 0.5);
  vec2 au = mode == 1 ? vec2(0.5 + vUv.x * 0.5, vUv.y) : vec2(vUv.x, vUv.y * 0.5);
  vec3 c = texture2D(map, cu).rgb;
  float a = texture2D(map, au).r;
  gl_FragColor = vec4(c, a * opacity);
  #include <colorspace_fragment>
}`;
/** 透明视频：一半是彩色画面，另一半是黑白透明度（iPhone 也能显示透明） */
function packedMaterial(tex: THREE.Texture, pack: 'side' | 'stack') {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, opacity: { value: 1 }, mode: { value: pack === 'side' ? 1 : 2 } },
    vertexShader: CHROMA_VS, fragmentShader: PACK_FS, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
}
function chromaMaterial(tex: THREE.Texture, color: string, similarity: number) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, keyColor: { value: new THREE.Color(color) }, similarity: { value: similarity }, opacity: { value: 1 } },
    vertexShader: CHROMA_VS, fragmentShader: CHROMA_FS, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
}

const smooth = (x: number) => x * x * (3 - 2 * x);
const lerp3 = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** 关键帧插值：第 0 秒是物体本身的位置 */
export function sampleKeyframes(d: SceneObject, t: number): { position: Vec3; rotation: Vec3; scale: Vec3 } {
  const kfs: Keyframe[] = [{ t: 0, position: d.position, rotation: d.rotation, scale: d.scale }, ...d.keyframes];
  const total = kfs[kfs.length - 1].t;
  let tt = Math.max(0, t);
  if (total > 0) tt = d.kfLoop ? tt % total : Math.min(tt, total);
  for (let i = 1; i < kfs.length; i++) {
    if (tt <= kfs[i].t) {
      const a = kfs[i - 1], b = kfs[i];
      const k = smooth(clamp((tt - a.t) / Math.max(1e-4, b.t - a.t), 0, 1));
      return { position: lerp3(a.position, b.position, k), rotation: lerp3(a.rotation, b.rotation, k), scale: lerp3(a.scale, b.scale, k) };
    }
  }
  const last = kfs[kfs.length - 1];
  return { position: last.position, rotation: last.rotation, scale: last.scale };
}

export function createRuntime(initial: Scene, opts: RuntimeOptions) {
  let scene = initial;
  const getLang = opts.getLang ?? (() => 'zh' as LangKey);
  const root = new THREE.Group();
  root.name = 'sceneRoot';
  const items = new Map<string, Item>();
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  const gltf = new GLTFLoader();
  gltf.setCrossOrigin('anonymous');
  const cache = new Map<string, { t: THREE.Texture | null; cbs: ((t: THREE.Texture) => void)[] }>();
  const geo = new THREE.PlaneGeometry(1, 1);
  const Z = new THREE.Vector3(0, 0, 1);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qz = new THREE.Quaternion();
  let t0 = performance.now();
  let lastNow = performance.now();
  let playing = opts.mode === 'play';
  let activeId = '';
  const timers = new Set<number>();
  const clearTimers = () => {
    timers.forEach((t) => window.clearTimeout(t));
    timers.clear();
  };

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
  function setOpacity(it: Item, v: number) {
    if (it.model) {
      it.model.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(m) ? m : m ? [m] : []).forEach((mm) => {
          const base = (mm.userData.baseOpacity as number | undefined) ?? (mm.userData.baseOpacity = mm.opacity);
          mm.transparent = v < 0.999 || mm.userData.wasTransparent === true;
          mm.opacity = base * v;
        });
      });
      return;
    }
    if (it.mat instanceof THREE.ShaderMaterial) it.mat.uniforms.opacity.value = v;
    else it.mat.opacity = v;
  }
  function clearMedia(it: Item) {
    it.disposeMedia?.();
    it.disposeMedia = undefined;
    it.video = undefined;
    it.gif = undefined;
    it.fxTick = undefined;
    it.mixer = undefined;
    if (it.model) {
      it.g.remove(it.model);
      it.model = undefined;
    }
    it.mesh.visible = true;
  }
  function useBasic(it: Item) {
    if (!(it.mat instanceof THREE.MeshBasicMaterial)) {
      it.mat.dispose();
      it.mat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, alphaTest: 0.02 });
      it.mesh.material = it.mat;
    }
    return it.mat as THREE.MeshBasicMaterial;
  }
  function content(it: Item) {
    const d = it.def;
    if (d.type === 'label') {
      const L = objectLabel(scene, d, getLang());
      const act = activeId === d.id;
      const key = `label|${L.text}|${L.icon}|${L.color}|${act}`;
      if (key === it.key) return;
      if (!it.key.startsWith('label|')) clearMedia(it);
      it.key = key;
      const mat = useBasic(it);
      const c = labelCanvas(L.text, L.icon, L.color, act);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = 4;
      if (mat.map && it.ownMap) mat.map.dispose();
      mat.map = tx;
      it.ownMap = true;
      mat.depthTest = false;
      it.mesh.renderOrder = 10;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
      setAspect(it, c.height / c.width);
      return;
    }
    if (d.type === 'effect') {
      const fkey = `fx|${JSON.stringify(d.fx)}`;
      if (fkey === it.key) return;
      clearMedia(it);
      it.key = fkey;
      const h = createEffect(d.fx);
      it.model = h.group;
      it.g.add(h.group);
      it.fxTick = h.tick;
      it.disposeMedia = () => h.dispose();
      const mat = useBasic(it);
      if (it.ownMap && mat.map) mat.map.dispose();
      const bt = new THREE.CanvasTexture(effectBadge(EFFECT_LABELS[d.fx.preset] || '特效'));
      bt.colorSpace = THREE.SRGBColorSpace;
      mat.map = bt;
      mat.color.set(0xffffff);
      mat.depthTest = true;
      mat.needsUpdate = true;
      it.ownMap = true;
      it.mesh.renderOrder = 0;
      setAspect(it, 1);
      it.mesh.visible = opts.mode === 'edit' && !playing;
      return;
    }
    const aid = d.asset;
    const a = scene.assets[aid];
    it.mesh.renderOrder = 0;
    const key = a ? `${d.type}|${a.src}|${d.media.chroma}|${d.media.similarity}|${d.media.muted}|${d.media.loop}|${d.media.modelAnim}|${d.media.alphaPack}|${d.media.tint}|${d.media.clip}|${d.media.shadow}` : 'missing';
    if (key === it.key) return;
    clearMedia(it);
    it.key = key;
    if (!a) {
      const mat = useBasic(it);
      mat.map = null;
      mat.color.set(0xcbd5e1);
      mat.needsUpdate = true;
      return;
    }
    if (d.type === 'model') {
      it.mesh.visible = false;
      let alive = true;
      it.disposeMedia = () => { alive = false; };
      gltf.load(a.src, (res) => {
        if (!alive || items.get(d.id) !== it) return;
        const inner = res.scene;
        const box = new THREE.Box3().setFromObject(inner);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const k = 1 / Math.max(1e-6, size.x, size.y, size.z);
        const holder = new THREE.Group();
        inner.position.set(-center.x, -box.min.y, -center.z);
        holder.add(inner);
        holder.scale.setScalar(k);
        holder.traverse((o) => {
          o.userData.owner = d.id;
          const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
          (Array.isArray(m) ? m : m ? [m] : []).forEach((mm) => { mm.userData.wasTransparent = mm.transparent; });
        });
        it.model = holder;
        it.g.add(holder);
        if (d.media.tint) {
          const tc = new THREE.Color(d.media.tint);
          holder.traverse((o) => {
            const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
            (Array.isArray(m) ? m : m ? [m] : []).forEach((mm) => {
              const cm = mm as THREE.MeshStandardMaterial;
              if (cm.color) cm.color.copy(tc);
            });
          });
        }
        if (d.media.shadow) {
          const sc = document.createElement('canvas');
          sc.width = sc.height = 128;
          const sg = sc.getContext('2d')!;
          const gr = sg.createRadialGradient(64, 64, 8, 64, 64, 64);
          gr.addColorStop(0, 'rgba(0,0,0,.42)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          sg.fillStyle = gr;
          sg.fillRect(0, 0, 128, 128);
          const st = new THREE.CanvasTexture(sc);
          const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false }));
          sh.rotation.x = -Math.PI / 2;
          sh.position.y = 0.002;
          const w = Math.max(size.x, size.z) * k * 1.3;
          sh.scale.set(w, w, 1);
          sh.raycast = () => undefined;
          holder.add(sh);
          sh.scale.divideScalar(k);
        }
        if (res.animations.length && d.media.modelAnim) {
          const mixer = new THREE.AnimationMixer(inner);
          const clips = d.media.clip >= 0 && res.animations[d.media.clip] ? [res.animations[d.media.clip]] : res.animations;
          clips.forEach((clip) => {
            const act = mixer.clipAction(clip);
            if (!d.media.loop) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; }
            act.play();
          });
          mixer.addEventListener('finished', () => fireAnimEnd(it));
          it.mixer = mixer;
        }
        it.clips = res.animations.map((c, i) => c.name || `动画 ${i + 1}`);
        opts.onModelInfo?.(d.id, it.clips);
        it.disposeMedia = () => {
          holder.traverse((o) => {
            const mesh = o as THREE.Mesh;
            mesh.geometry?.dispose?.();
          });
        };
      }, undefined, () => undefined);
      return;
    }
    if (d.type === 'video') {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous';
      v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      v.muted = d.media.muted || !playing;
      v.loop = d.media.loop;
      v.preload = 'auto';
      v.src = a.src;
      const vt = new THREE.VideoTexture(v);
      vt.colorSpace = THREE.SRGBColorSpace;
      const pack = d.media.alphaPack;
      const packAsp = (w: number, h: number) => (pack === 'side' ? h / Math.max(1, w / 2) : pack === 'stack' ? h / 2 / Math.max(1, w) : h / Math.max(1, w));
      if (pack !== 'none') {
        it.mat.dispose();
        it.mat = packedMaterial(vt, pack);
        it.mesh.material = it.mat;
      } else if (d.media.chroma) {
        it.mat.dispose();
        it.mat = chromaMaterial(vt, d.media.chroma, d.media.similarity);
        it.mesh.material = it.mat;
      } else {
        const mat = useBasic(it);
        mat.map = vt;
        mat.color.set(0xffffff);
        mat.needsUpdate = true;
      }
      it.ownMap = true;
      if (a.w && a.h) setAspect(it, packAsp(a.w, a.h));
      v.addEventListener('loadedmetadata', () => { if (v.videoWidth) setAspect(it, packAsp(v.videoWidth, v.videoHeight)); });
      v.addEventListener('ended', () => fireAnimEnd(it));
      it.video = v;
      it.disposeMedia = () => {
        v.pause();
        v.removeAttribute('src');
        v.load();
        vt.dispose();
      };
      return;
    }
    if (d.type === 'gif') {
      const mat = useBasic(it);
      let alive = true;
      it.disposeMedia = () => { alive = false; };
      if (a.w && a.h) setAspect(it, a.h / a.w);
      createGifPlayer(a.src).then((p) => {
        if (!alive || items.get(d.id) !== it) return p?.dispose();
        if (!p) return;
        const ct = new THREE.CanvasTexture(p.canvas);
        ct.colorSpace = THREE.SRGBColorSpace;
        mat.map = ct;
        mat.color.set(0xffffff);
        mat.needsUpdate = true;
        it.ownMap = true;
        p.onFrame = () => { ct.needsUpdate = true; };
        setAspect(it, p.canvas.height / Math.max(1, p.canvas.width));
        it.gif = p;
        it.disposeMedia = () => { p.dispose(); ct.dispose(); };
      });
      return;
    }
    const mat = useBasic(it);
    mat.depthTest = true;
    mat.color.set(0xffffff);
    if (a.w && a.h) setAspect(it, a.h / a.w);
    tex(a.src, (t) => {
      if (it.def.asset !== aid || items.get(d.id) !== it || it.key !== key) return;
      if (it.ownMap && mat.map) mat.map.dispose();
      mat.map = t;
      it.ownMap = false;
      mat.needsUpdate = true;
      const im = t.image as HTMLImageElement | undefined;
      if (im && im.width) setAspect(it, im.height / im.width);
    });
  }
  function apply(it: Item, p: Vec3, r: Vec3, s: Vec3) {
    it.g.position.set(p[0], p[1], p[2]);
    it.g.rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG);
    it.g.scale.set(s[0] || 1e-3, s[1] || 1e-3, s[2] || 1e-3);
  }
  function base(it: Item) {
    const d = it.def;
    apply(it, d.position, d.rotation, d.scale);
  }
  function build(def: SceneObject) {
    const g = new THREE.Group();
    g.name = def.id;
    g.userData.id = def.id;
    const mat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, alphaTest: 0.02 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.id = def.id;
    g.add(mesh);
    const it: Item = { def, g, mesh, mat, aspect: 1, key: '', shown: def.visible !== false, startAt: 0, ownMap: false, animEndFired: false, pulseUntil: 0, gRot: 0, gScale: 1 };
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
  function media(it: Item, on: boolean, dt: number) {
    if (it.video) {
      if (on && it.video.paused) {
        it.video.muted = it.def.media.muted || !playing;
        it.video.play().catch(() => {
          if (!it.video) return;
          it.video.muted = true;
          it.video.play().catch(() => undefined);
        });
      } else if (!on && !it.video.paused) it.video.pause();
    }
    if (on) {
      it.gif?.tick(dt);
      it.mixer?.update(dt);
      it.fxTick?.(dt);
    }
  }
  function update(now: number, cam?: THREE.Camera) {
    const t = (now - t0) / 1000;
    const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    items.forEach((it) => {
      const d = it.def, A = d.anim;
      if (d.type === 'effect') it.mesh.visible = opts.mode === 'edit' && !playing;
      if (!playing) {
        it.g.visible = !(opts.mode === 'edit' && d.hidden);
        setOpacity(it, (d.opacity ?? 1) * (d.visible === false ? 0.35 : 1));
        if (d.billboard && cam) face(it, cam, 0);
        media(it, true, dt);
        return;
      }
      if (!it.shown) {
        it.g.visible = false;
        media(it, false, dt);
        return;
      }
      const local = t - it.startAt - (A.delay || 0);
      const hasEnter = A.enter && A.enter !== 'none';
      if (hasEnter && local < 0) {
        it.g.visible = false;
        media(it, false, dt);
        return;
      }
      it.g.visible = true;
      media(it, true, dt);
      const lt = Math.max(0, local);
      if (!it.animEndFired && !(d.type === 'video')) {
        const kfTotal = d.keyframes.length ? d.keyframes[d.keyframes.length - 1].t : 0;
        const enterEnd = hasEnter ? Math.max(0.05, A.duration || 0.6) : 0;
        const end = d.keyframes.length && !d.kfLoop ? Math.max(kfTotal, enterEnd) : enterEnd;
        if (end > 0 && lt >= end) fireAnimEnd(it);
      }
      if (d.keyframes.length) {
        const k = sampleKeyframes(d, lt);
        apply(it, k.position, k.rotation, k.scale);
      } else base(it);
      const p = hasEnter ? clamp(local / Math.max(0.05, A.duration || 0.6), 0, 1) : 1;
      let op = 1, s = 1, dz = 0, rz = 0;
      switch (hasEnter ? A.enter : 'none') {
        case 'fade': op = easeOut(p); break;
        case 'pop': s = Math.max(0.001, easeOutBack(p)); op = clamp(p * 3, 0, 1); break;
        case 'rise': dz = -(1 - easeOut(p)) * 0.25; op = clamp(p * 2, 0, 1); break;
        case 'drop': dz = (1 - easeOut(p)) * 0.35; op = clamp(p * 2, 0, 1); break;
        case 'spin': rz = (1 - easeOut(p)) * -Math.PI * 1.2; s = 0.3 + 0.7 * easeOutBack(p); op = clamp(p * 2.5, 0, 1); break;
        case 'unfold': if (p < 1) it.g.rotation.x = d.rotation[0] * DEG * easeOutBack(p); op = clamp(p * 3, 0, 1); break;
        default: break;
      }
      const sp = A.speed || 1, am = A.amp ?? 1;
      switch (A.loop) {
        case 'bob': dz += Math.sin(lt * 2.2 * sp) * 0.015 * am; break;
        case 'spin': rz += lt * 1.2 * sp; break;
        case 'pulse': s *= 1 + Math.sin(lt * 3 * sp) * 0.05 * am; break;
        case 'sway': rz += Math.sin(lt * 2 * sp) * 0.12 * am; break;
        default: break;
      }
      it.g.position.z += dz;
      if (it.gRot) it.g.rotateY(it.gRot);
      if (it.gScale !== 1) s *= it.gScale;
      if (it.pulseUntil > now) s *= 1 + Math.abs(Math.sin(((it.pulseUntil - now) / 1600) * Math.PI * 4)) * 0.18;
      if (s !== 1) it.g.scale.multiplyScalar(s);
      if (d.billboard && cam) face(it, cam, rz);
      else if (rz) {
        qz.setFromAxisAngle(Z, rz);
        it.g.quaternion.premultiply(qz);
      }
      setOpacity(it, (d.opacity ?? 1) * op);
    });
  }
  function start() {
    clearTimers();
    t0 = performance.now();
    playing = true;
    items.forEach((it) => {
      it.shown = it.def.visible !== false;
      it.startAt = 0;
      it.animEndFired = false;
      it.pulseUntil = 0;
      it.gRot = 0;
      it.gScale = 1;
      if (it.video) {
        it.video.currentTime = 0;
        it.video.muted = it.def.media.muted;
      }
    });
    fire('found');
  }
  function stop() {
    clearTimers();
    playing = false;
    items.forEach((it) => {
      base(it);
      it.g.visible = true;
      if (it.video) it.video.muted = true;
    });
  }
  function setShown(id: string, v: boolean) {
    const it = items.get(id);
    if (!it) return;
    it.shown = v;
    if (v) {
      it.startAt = (performance.now() - t0) / 1000;
      it.animEndFired = false;
      if (it.video) it.video.currentTime = 0;
    }
  }
  function ownerOf(o: THREE.Object3D | null): Item | undefined {
    let cur: THREE.Object3D | null = o;
    while (cur) {
      const id = cur.userData.id as string | undefined;
      if (id && items.get(id)?.g === cur) return items.get(id);
      cur = cur.parent;
    }
    return undefined;
  }
  function pick(ray: THREE.Raycaster, all = false): SceneObject | null {
    const gs: THREE.Object3D[] = [];
    items.forEach((it) => {
      if (opts.mode === 'edit' && !playing && (it.def.hidden || it.def.locked)) return;
      if (all || (it.g.visible && it.shown)) gs.push(it.g);
    });
    const hits = ray.intersectObjects(gs, true).filter((h) => h.object.visible);
    for (const h of hits) {
      const it = ownerOf(h.object);
      if (!it) continue;
      if (all || isInteractive(it.def)) return it.def;
    }
    return null;
  }
  /** 执行一个动作：显示 / 隐藏 / 提醒 / 重播在场景里完成，其余（卡片、讲解、链接、音效）交给页面 */
  function runAction(def: SceneObject, act: ObjectClick, at?: TapPoint, auto = false) {
    const self = act.targets.length ? act.targets : [def.id];
    if (act.action === 'show' || act.action === 'hide' || act.action === 'toggle') {
      act.targets.forEach((id) => {
        const it = items.get(id);
        if (it) setShown(id, act.action === 'show' ? true : act.action === 'hide' ? false : !it.shown);
      });
    } else if (act.action === 'highlight') {
      const until = performance.now() + 1600;
      self.forEach((id) => {
        const it = items.get(id);
        if (it) it.pulseUntil = until;
      });
    } else if (act.action === 'replay') {
      self.forEach((id) => setShown(id, true));
    }
    opts.onAction?.(act === def.click ? def : { ...def, click: act }, at, auto);
  }
  /** 找到射线碰到的、允许游客手势的物体 */
  function pickGesture(ray: THREE.Raycaster): string | null {
    const gs: THREE.Object3D[] = [];
    items.forEach((it) => {
      if (it.def.media.gesture && it.g.visible && it.shown) gs.push(it.g);
    });
    for (const h of ray.intersectObjects(gs, true)) {
      const it = ownerOf(h.object);
      if (it) return it.def.id;
    }
    return null;
  }
  function gesture(id: string, dRot: number, kScale: number) {
    const it = items.get(id);
    if (!it) return;
    it.gRot += dRot;
    it.gScale = clamp(it.gScale * kScale, 0.3, 4);
  }
  function trigger(def: SceneObject, at?: TapPoint) {
    runAction(def, def.click, at, false);
    fire('click', { id: def.id });
  }
  /** 触发事件：找到所有匹配的事件，按各自的延迟执行 */
  function fire(on: EventTrigger, info: { id?: string; spot?: string } = {}) {
    if (!playing) return;
    items.forEach((it) => {
      it.def.events.forEach((e) => {
        const match =
          on === 'found' ? e.on === 'found' || e.on === 'delay' :
          on === 'click' || on === 'animEnd' ? e.on === on && it.def.id === info.id :
          on === 'narrEnd' ? e.on === 'narrEnd' && (!e.when || e.when === info.spot) :
          e.on === on;
        if (!match) return;
        const id = it.def.id;
        const t = window.setTimeout(() => {
          timers.delete(t);
          const cur = items.get(id);
          if (cur && playing) runAction(cur.def, e.do, undefined, true);
        }, Math.max(0, e.after || 0) * 1000);
        timers.add(t);
      });
    });
  }
  function fireAnimEnd(it: Item) {
    if (!playing || it.animEndFired || !it.shown) return;
    it.animEndFired = true;
    fire('animEnd', { id: it.def.id });
  }
  function remove(id: string) {
    const it = items.get(id);
    if (!it) return;
    clearMedia(it);
    root.remove(it.g);
    if (it.ownMap && it.mat instanceof THREE.MeshBasicMaterial && it.mat.map) it.mat.map.dispose();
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
        it.def = d;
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
  /** 暂停所有视频（页面切到后台、离开 AR 时） */
  function pauseMedia() {
    items.forEach((it) => it.video?.pause());
  }
  function dispose() {
    clearTimers();
    [...items.keys()].forEach(remove);
    cache.forEach((e) => e.t?.dispose());
    cache.clear();
    geo.dispose();
  }
  scene.objects.forEach(build);
  return {
    root,
    update,
    fire,
    fireAnimEnd: (id: string) => { const it = items.get(id); if (it) fireAnimEnd(it); },
    pickGesture,
    gesture,
    start,
    stop,
    pick,
    trigger,
    setShown,
    sync,
    refreshLabels,
    setActive,
    pauseMedia,
    dispose,
    isPlaying: () => playing,
    itemOf: (id: string) => items.get(id),
  };
}
export type SceneRuntime = ReturnType<typeof createRuntime>;
