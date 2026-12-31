/* 两种显示方式：AR（MindAR 识别海报）和悬浮（不需要海报），都用同一个场景运行时 */
import * as THREE from 'three';
import { createRuntime, type SceneRuntime, type TapPoint } from '@/features/scene/runtime';
import type { LangKey, Scene, SceneObject } from '@/types/scene';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface StageOptions {
  scene: Scene;
  getLang: () => LangKey;
  onAction: (def: SceneObject, at?: TapPoint) => void;
  canTap: () => boolean;
}
export interface Stage {
  rt: SceneRuntime;
  dispose: () => void;
}

function makeMotes(group: THREE.Object3D) {
  const dc = document.createElement('canvas');
  dc.width = dc.height = 64;
  const dg = dc.getContext('2d')!;
  const gr = dg.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(120,170,255,.9)');
  gr.addColorStop(1, 'rgba(120,170,255,0)');
  dg.fillStyle = gr;
  dg.fillRect(0, 0, 64, 64);
  const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const ms = Array.from({ length: 22 }, () => {
    const m = new THREE.Sprite(mat);
    const r = () => (Math.random() - 0.5) * 0.95;
    m.position.set(r(), r(), 0.06 + Math.random() * 0.4);
    m.userData.v = 0.04 + Math.random() * 0.08;
    m.scale.setScalar(0.012 + Math.random() * 0.018);
    group.add(m);
    return m;
  });
  return (dt: number) =>
    ms.forEach((m) => {
      m.position.z += (m.userData.v as number) * dt;
      if (m.position.z > 0.5) m.position.set((Math.random() - 0.5) * 0.95, (Math.random() - 0.5) * 0.95, 0.06);
    });
}

export const loadArEngine = () => import('@/vendor/mindar/mindar-image-three.prod.js');

export async function startArStage(container: HTMLElement, targetSrc: string, o: StageOptions & { onFound: () => void; onLost: () => void }): Promise<Stage> {
  const { MindARThree } = await loadArEngine();
  container.innerHTML = '';
  const mindar = new MindARThree({
    container, imageTargetSrc: targetSrc, uiLoading: 'no', uiScanning: 'no', uiError: 'no',
    filterMinCF: 0.0001, filterBeta: 0.004, warmupTolerance: 3, missTolerance: 8,
  });
  const { renderer, scene, camera } = mindar;
  const anchor = mindar.addAnchor(0);
  const rt = createRuntime(o.scene, { mode: 'play', getLang: o.getLang, onAction: o.onAction });
  anchor.group.add(rt.root);
  const motes = makeMotes(anchor.group);
  let started = false, lostAt = 0, last = performance.now(), disposed = false;
  anchor.onTargetFound = () => {
    if (!started || performance.now() - lostAt > 3000) {
      rt.start();
      started = true;
    }
    o.onFound();
  };
  anchor.onTargetLost = () => {
    lostAt = performance.now();
    o.onLost();
  };
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    rt.update(now, camera);
    motes(dt);
    renderer.render(scene, camera);
  });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const onTap = (e: MouseEvent) => {
    if (!o.canTap()) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const def = rt.pick(ray);
    if (def) rt.trigger(def, { x: e.clientX, y: e.clientY });
  };
  container.addEventListener('click', onTap);
  const stage: Stage = {
    rt,
    dispose() {
      if (disposed) return;
      disposed = true;
      container.removeEventListener('click', onTap);
      renderer.setAnimationLoop(null);
      try { mindar.stop(); } catch { /* 相机可能还没启动 */ }
      try { renderer.dispose(); } catch { /* ignore */ }
      rt.dispose();
      container.innerHTML = '';
    },
  };
  try {
    await mindar.start();
  } catch (e) {
    stage.dispose();
    throw e instanceof Error ? e : new Error('NotAllowedError');
  }
  return stage;
}

export function startFloatStage(container: HTMLElement, o: StageOptions): Stage {
  container.innerHTML = '';
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 50);
  const anchor = new THREE.Group();
  anchor.rotation.x = -Math.PI / 2;
  scene.add(anchor);
  const sc = document.createElement('canvas');
  sc.width = sc.height = 256;
  const sg = sc.getContext('2d')!;
  const grd = sg.createRadialGradient(128, 128, 30, 128, 128, 128);
  grd.addColorStop(0, 'rgba(15,23,42,.45)');
  grd.addColorStop(1, 'rgba(15,23,42,0)');
  sg.fillStyle = grd;
  sg.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.position.z = -0.03;
  anchor.add(shadow);
  const rt = createRuntime(o.scene, { mode: 'play', getLang: o.getLang, onAction: o.onAction });
  anchor.add(rt.root);
  const motes = makeMotes(anchor);
  const v = { theta: -0.12, phi: 0.9, zoom: 1, gx: 0, gy: 0, base: 2 };
  function fit() {
    const w = container.clientWidth || window.innerWidth, h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.setViewOffset(w, h, 0, h * 0.1, w, h);
    camera.updateProjectionMatrix();
    v.base = Math.max(1.6, 0.7 / (Math.tan((22.5 * Math.PI) / 180) * camera.aspect));
  }
  function place() {
    const d = v.base * v.zoom, th = v.theta + v.gx, ph = clamp(v.phi + v.gy, 0.2, 1.4);
    camera.position.set(d * Math.sin(ph) * Math.sin(th), d * Math.cos(ph), d * Math.sin(ph) * Math.cos(th));
    camera.lookAt(0, 0, 0);
  }
  const ptrs = new Map<number, { x: number; y: number; sx: number; sy: number }>();
  let pinch: { d: number; z: number } | null = null, moved = false;
  const el = renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const onDown = (e: PointerEvent) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    moved = false;
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: v.zoom };
    }
  };
  const onMove = (e: PointerEvent) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 6) moved = true;
    if (ptrs.size === 1 && moved) {
      v.theta -= dx * 0.008;
      v.phi = clamp(v.phi - dy * 0.006, 0.25, 1.35);
    } else if (pinch) {
      const [a, b] = [...ptrs.values()];
      v.zoom = clamp((pinch.z * pinch.d) / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), 0.5, 1.8);
    }
  };
  const onUp = (e: PointerEvent) => {
    const had = ptrs.has(e.pointerId);
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (had && !moved && e.type === 'pointerup' && o.canTap()) {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const def = rt.pick(ray);
      if (def) rt.trigger(def, { x: e.clientX, y: e.clientY });
    }
  };
  const onWheel = (e: WheelEvent) => {
    v.zoom = clamp(v.zoom * (e.deltaY > 0 ? 1.07 : 0.93), 0.5, 1.8);
  };
  const onOri = (e: DeviceOrientationEvent) => {
    if (e.gamma == null) return;
    v.gx = clamp(e.gamma, -35, 35) * 0.006;
    v.gy = clamp((e.beta || 60) - 60, -30, 30) * -0.004;
  };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('deviceorientation', onOri);
  const ro = new ResizeObserver(fit);
  ro.observe(container);
  let raf = 0, last = performance.now();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    place();
    rt.update(now, camera);
    motes(dt);
    renderer.render(scene, camera);
  };
  fit();
  rt.start();
  loop();
  return {
    rt,
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('deviceorientation', onOri);
      rt.dispose();
      renderer.dispose();
      container.innerHTML = '';
    },
  };
}
