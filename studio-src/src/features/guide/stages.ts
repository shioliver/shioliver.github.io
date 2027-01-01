/* 两种显示方式：AR（MindAR 识别海报，支持一次识别多张）和悬浮（不需要海报），都用同一个场景运行时 */
import * as THREE from 'three';
import { createRuntime, type SceneRuntime, type TapPoint } from '@/features/scene/runtime';
import type { LangKey, Scene, SceneObject } from '@/types/scene';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface StageOptions {
  scene: Scene;
  getLang: () => LangKey;
  onAction: (def: SceneObject, at?: TapPoint, auto?: boolean) => void;
  canTap: () => boolean;
}
export interface Stage {
  /** 当前正在显示的作品 */
  rt: SceneRuntime;
  rts: SceneRuntime[];
  setIndex: (i: number) => void;
  /** 拍照：把相机画面和 AR 内容合成一张图 */
  capture: () => Promise<HTMLCanvasElement>;
  dispose: () => void;
}

/** 在渲染完成的那一帧里截图（不需要 preserveDrawingBuffer） */
function makeCapture(container: HTMLElement, renderer: THREE.WebGLRenderer, background?: () => HTMLVideoElement | null) {
  let pending: ((c: HTMLCanvasElement) => void)[] = [];
  return {
    capture: () => new Promise<HTMLCanvasElement>((res) => pending.push(res)),
    after() {
      if (!pending.length) return;
      const W = container.clientWidth || window.innerWidth, H = container.clientHeight || window.innerHeight;
      const k = Math.min(2, window.devicePixelRatio || 1);
      const c = document.createElement('canvas');
      c.width = Math.round(W * k);
      c.height = Math.round(H * k);
      const g = c.getContext('2d');
      if (g) {
        const v = background?.() || (container.querySelector('video') as HTMLVideoElement | null);
        if (v && v.videoWidth) {
          const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
          const vw = v.videoWidth * s, vh = v.videoHeight * s;
          g.drawImage(v, (c.width - vw) / 2, (c.height - vh) / 2, vw, vh);
        } else {
          const gr = g.createLinearGradient(0, 0, 0, c.height);
          gr.addColorStop(0, '#dbe7ff');
          gr.addColorStop(1, '#f3f6fb');
          g.fillStyle = gr;
          g.fillRect(0, 0, c.width, c.height);
        }
        g.drawImage(renderer.domElement, 0, 0, c.width, c.height);
      }
      const cbs = pending;
      pending = [];
      cbs.forEach((f) => f(c));
    },
  };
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

export interface ArStageOptions {
  scenes: Scene[];
  getLang: () => LangKey;
  onAction: (def: SceneObject, at?: TapPoint, auto?: boolean) => void;
  canTap: () => boolean;
  onFound: (i: number) => void;
  onLost: (i: number) => void;
}

/** AR：一份识别数据里可以有多张识别图（合集），第 i 张图对应第 i 个作品 */
export async function startArStage(container: HTMLElement, targetSrc: string, o: ArStageOptions): Promise<Stage> {
  const { MindARThree } = await loadArEngine();
  container.innerHTML = '';
  const mindar = new MindARThree({
    container, imageTargetSrc: targetSrc, maxTrack: 1, uiLoading: 'no', uiScanning: 'no', uiError: 'no',
    filterMinCF: 0.0001, filterBeta: 0.004, warmupTolerance: 3, missTolerance: 8,
  });
  const { renderer, scene, camera } = mindar;
  const shot = makeCapture(container, renderer);
  let current = 0;
  const anchors = o.scenes.map((sc, i) => {
    const anchor = mindar.addAnchor(i);
    const rt = createRuntime(sc, { mode: 'play', getLang: o.getLang, onAction: o.onAction });
    anchor.group.add(rt.root);
    const motes = makeMotes(anchor.group);
    const st = { anchor, rt, motes, started: false, lostAt: 0, visible: false };
    anchor.onTargetFound = () => {
      st.visible = true;
      current = i;
      if (!st.started || performance.now() - st.lostAt > 3000) {
        rt.start();
        st.started = true;
      }
      o.onFound(i);
    };
    anchor.onTargetLost = () => {
      st.visible = false;
      st.lostAt = performance.now();
      rt.pauseMedia();
      o.onLost(i);
    };
    return st;
  });
  let last = performance.now(), disposed = false;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    anchors.forEach((a) => {
      a.rt.update(now, camera);
      a.motes(dt);
    });
    renderer.render(scene, camera);
    shot.after();
  });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const onTap = (e: MouseEvent) => {
    if (!o.canTap()) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    for (const a of anchors) {
      if (!a.visible) continue;
      const def = a.rt.pick(ray);
      if (def) {
        a.rt.trigger(def, { x: e.clientX, y: e.clientY });
        return;
      }
    }
  };
  container.addEventListener('click', onTap);
  const touches = new Map<number, { x: number; y: number }>();
  let arGrab: { rt: SceneRuntime; id: string } | null = null, arPinch = 0;
  const arDown = (e: PointerEvent) => {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size !== 1) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    arGrab = null;
    for (const a of anchors) {
      if (!a.visible) continue;
      const id = a.rt.pickGesture(ray);
      if (id) { arGrab = { rt: a.rt, id }; break; }
    }
  };
  const arMove = (e: PointerEvent) => {
    const p = touches.get(e.pointerId);
    if (!p || !arGrab) return;
    const dx = e.clientX - p.x;
    p.x = e.clientX;
    p.y = e.clientY;
    if (touches.size === 1) arGrab.rt.gesture(arGrab.id, dx * 0.012, 1);
    else if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (arPinch) arGrab.rt.gesture(arGrab.id, 0, d / arPinch);
      arPinch = d;
    }
  };
  const arUp = (e: PointerEvent) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) arPinch = 0;
    if (!touches.size) arGrab = null;
  };
  container.addEventListener('pointerdown', arDown);
  container.addEventListener('pointermove', arMove);
  container.addEventListener('pointerup', arUp);
  container.addEventListener('pointercancel', arUp);
  const stage: Stage = {
    get rt() {
      return anchors[current].rt;
    },
    rts: anchors.map((a) => a.rt),
    setIndex: (i) => {
      if (anchors[i]) current = i;
    },
    capture: shot.capture,
    dispose() {
      if (disposed) return;
      disposed = true;
      container.removeEventListener('click', onTap);
      container.removeEventListener('pointerdown', arDown);
      container.removeEventListener('pointermove', arMove);
      container.removeEventListener('pointerup', arUp);
      container.removeEventListener('pointercancel', arUp);
      renderer.setAnimationLoop(null);
      try { mindar.stop(); } catch { /* 相机可能还没启动 */ }
      try { renderer.dispose(); } catch { /* ignore */ }
      anchors.forEach((a) => a.rt.dispose());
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

export function startFloatStage(container: HTMLElement, o: StageOptions & { background?: () => HTMLVideoElement | null }): Stage {
  container.innerHTML = '';
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const shot = makeCapture(container, renderer, o.background);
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
  let grab: string | null = null;
  const el = renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const onDown = (e: PointerEvent) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    moved = false;
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (ptrs.size === 1) {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      grab = rt.pickGesture(ray);
    }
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
    if (ptrs.size === 1 && moved && grab) {
      rt.gesture(grab, dx * 0.012, 1);
    } else if (ptrs.size === 2 && grab && pinch) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      rt.gesture(grab, 0, d / Math.max(1, pinch.d));
      pinch.d = d;
    } else if (ptrs.size === 1 && moved) {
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
    if (!ptrs.size) grab = null;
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
    shot.after();
  };
  fit();
  rt.start();
  loop();
  return {
    rt,
    rts: [rt],
    setIndex: () => undefined,
    capture: shot.capture,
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


/* ===================== 空间 AR（WebXR：识别地面/桌面，点击放置） ===================== */
interface XrHitResult { getPose(space: unknown): { transform: { matrix: Float32Array } } | undefined }
interface XrFrameLike { getHitTestResults(src: unknown): XrHitResult[] }
interface XrSessionLike {
  requestReferenceSpace(type: string): Promise<unknown>;
  requestHitTestSource?(o: { space: unknown }): Promise<{ cancel(): void }> | undefined;
  addEventListener(type: string, cb: () => void): void;
  end(): Promise<void>;
}
interface XrSystemLike {
  isSessionSupported(mode: string): Promise<boolean>;
  requestSession(mode: string, init: unknown): Promise<XrSessionLike>;
}
const xrSystem = () => (navigator as unknown as { xr?: XrSystemLike }).xr;

/** 这台手机 / 浏览器是否支持空间 AR（安卓 Chrome、三星浏览器等支持；苹果 Safari 暂不支持） */
export async function isSpaceArSupported(): Promise<boolean> {
  const xr = xrSystem();
  if (!xr || !window.isSecureContext) return false;
  try {
    return await xr.isSessionSupported('immersive-ar');
  } catch {
    return false;
  }
}

export interface SpaceStage extends Stage {
  replace: () => void;
  zoom: (k: number) => void;
}

/**
 * 必须在用户点击里直接调用（浏览器要求）。
 * overlay：AR 画面上仍然显示的网页界面（按钮、讲解面板）。
 */
export async function startSpaceStage(
  container: HTMLElement,
  overlay: HTMLElement,
  o: StageOptions & { onPlaced: () => void; onSearching: () => void; onEnd: () => void },
): Promise<SpaceStage> {
  const xr = xrSystem();
  if (!xr) throw new Error('no-xr');
  const session = await xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay', 'local-floor'],
    domOverlay: { root: overlay },
  });
  container.innerHTML = '';
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
  container.appendChild(renderer.domElement);
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 50);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(0.5, 2, 1);
  scene.add(sun);

  // 光圈：找到平面时显示
  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x4f8bff, transparent: true, opacity: 0.95 }),
  );
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);

  // 放置点：海报平放在地面上，作品“立”起来；宽度 = 海报打印宽度（米）
  const place = new THREE.Group();
  place.visible = false;
  scene.add(place);
  const anchor = new THREE.Group();
  anchor.rotation.x = -Math.PI / 2;
  place.add(anchor);
  const rt = createRuntime(o.scene, { mode: 'play', getLang: o.getLang, onAction: o.onAction });
  anchor.add(rt.root);
  const motes = makeMotes(anchor);
  const baseSize = Math.max(0.3, o.scene.settings.printWidth || 0.6);
  let zoom = 1;
  const applyScale = () => place.scale.setScalar(baseSize * zoom);
  applyScale();

  // 网页按钮上的点击不算作“放置”
  const onBeforeSelect = (e: Event) => {
    const t = e.target as HTMLElement | null;
    if (t && t.closest('button,a,input,select,textarea,section,nav,header,[data-xr-ui]')) e.preventDefault();
  };
  overlay.addEventListener('beforexrselect', onBeforeSelect);

  let placed = false, hitSource: { cancel(): void } | null = null, viewerSpace: unknown = null, disposed = false;
  const tmp = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3(), camPos = new THREE.Vector3();
  const ray = new THREE.Raycaster();

  function doPlace() {
    if (!reticle.visible) return;
    reticle.matrix.decompose(pos, quat, scl);
    place.position.copy(pos);
    renderer.xr.getCamera().getWorldPosition(camPos);
    place.rotation.set(0, Math.atan2(camPos.x - pos.x, camPos.z - pos.z), 0);
    place.visible = true;
    reticle.visible = false;
    placed = true;
    rt.start();
    o.onPlaced();
  }
  const controller = renderer.xr.getController(0);
  scene.add(controller);
  controller.addEventListener('select', () => {
    if (!placed) return doPlace();
    if (!o.canTap()) return;
    tmp.identity().extractRotation(controller.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    ray.ray.direction.set(0, 0, -1).applyMatrix4(tmp);
    const def = rt.pick(ray);
    if (def) rt.trigger(def, { x: window.innerWidth / 2, y: window.innerHeight / 2 });
  });

  await renderer.xr.setSession(session as unknown as Parameters<typeof renderer.xr.setSession>[0]);
  try {
    viewerSpace = await session.requestReferenceSpace('viewer');
    hitSource = (await session.requestHitTestSource?.({ space: viewerSpace })) || null;
  } catch {
    hitSource = null;
  }
  const shot = makeCapture(container, renderer);
  let last = performance.now();
  renderer.setAnimationLoop((_t: number, frame?: unknown) => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!placed && frame && hitSource) {
      const hits = (frame as XrFrameLike).getHitTestResults(hitSource);
      const pose = hits.length ? hits[0].getPose(renderer.xr.getReferenceSpace()) : undefined;
      reticle.visible = !!pose;
      if (pose) reticle.matrix.fromArray(pose.transform.matrix);
    }
    const cam = renderer.xr.getCamera();
    rt.update(now, cam);
    if (placed) motes(dt);
    renderer.render(scene, camera);
    shot.after();
  });

  const stage: SpaceStage = {
    rt,
    rts: [rt],
    setIndex: () => undefined,
    capture: shot.capture,
    replace() {
      placed = false;
      place.visible = false;
      rt.stop();
      rt.pauseMedia();
      o.onSearching();
    },
    zoom(k) {
      zoom = clamp(zoom * k, 0.25, 4);
      applyScale();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      overlay.removeEventListener('beforexrselect', onBeforeSelect);
      renderer.setAnimationLoop(null);
      try { hitSource?.cancel(); } catch { /* ignore */ }
      session.end().catch(() => undefined);
      rt.dispose();
      try { renderer.dispose(); } catch { /* ignore */ }
      container.innerHTML = '';
    },
  };
  session.addEventListener('end', () => {
    if (!disposed) {
      stage.dispose();
      o.onEnd();
    }
  });
  return stage;
}
