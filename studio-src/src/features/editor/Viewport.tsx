/* 编辑器 3D 画面：three.js + 变换手柄 + 热点编号 + 连接线（参考 Healix） */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { useEditorStore } from '@/stores/editor';
import { createRuntime, DEG, isInteractive } from '@/features/scene/runtime';
import type { Scene, SceneObject, Vec3 } from '@/types/scene';
import { addAssetObject, addLabelObject, DND_ASSET, DND_SPOT } from './actions';

export type CameraView = 'persp' | 'top' | 'phone';
export interface ViewportHandle {
  setView: (v: CameraView) => void;
  zoom: (f: number) => void;
  focusSelected: () => void;
}
/** 悬浮面板宽度（px），用来让 3D 内容居中在空白区域，并画连接线 */
export const LEFT_PANEL = 0;
export const RIGHT_PANEL = 376;
const VIEWS: Record<CameraView, Vec3> = { persp: [0, 1.15, 1.6], top: [0, 2.4, 0.001], phone: [0, 0.55, 1.8] };
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r1 = (v: number) => Math.round(v * 10) / 10;

export const Viewport = forwardRef<ViewportHandle, { onAction: (d: SceneObject) => void }>(function Viewport({ onAction }, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<(ViewportHandle & { groundAt: (x: number, y: number) => [number, number] }) | null>(null);
  const actionRef = useRef(onAction);
  actionRef.current = onAction;

  useImperativeHandle(ref, () => ({
    setView: (v) => apiRef.current?.setView(v),
    zoom: (f) => apiRef.current?.zoom(f),
    focusSelected: () => apiRef.current?.focusSelected(),
  }), []);

  useEffect(() => {
    const host = hostRef.current;
    const store = useEditorStore;
    const initial = store.getState().scene;
    if (!host || !initial) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'block h-full w-full outline-none';
    host.prepend(renderer.domElement);

    const world = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 100);
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.12;
    orbit.maxPolarAngle = Math.PI * 0.495;
    const grid = new THREE.GridHelper(6, 60, 0x9fb9ef, 0xd6e2f6);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.8;
    world.add(grid);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 0.865, 160), new THREE.MeshBasicMaterial({ color: 0x1f6bff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    world.add(ring);

    // 识别图平放在地面：anchor 坐标 = MindAR 锚点坐标
    const anchor = new THREE.Group();
    anchor.rotation.x = -Math.PI / 2;
    world.add(anchor);
    const posterMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.97, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), posterMat);
    poster.position.z = -0.002;
    anchor.add(poster);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: 0x1f6bff }));
    anchor.add(edge);

    const tc = new TransformControls(camera, renderer.domElement);
    tc.setSize(0.85);
    world.add(tc);
    const box = new THREE.BoxHelper(new THREE.Object3D(), 0x1f6bff);
    box.visible = false;
    world.add(box);

    const rt = createRuntime(initial, { mode: 'edit', onModelInfo: (id, c) => store.setState((st) => ({ modelClips: { ...st.modelClips, [id]: c } })), getLang: () => store.getState().lang, onAction: (d, _at, auto) => { if (!auto || ['card', 'narrate', 'link', 'sound'].includes(d.click.action) || d.click.spot) actionRef.current(d); } });
    anchor.add(rt.root);

    // ---------- 识别图贴图 ----------
    const loader = new THREE.TextureLoader();
    let posterKey = '';
    function updatePoster(scene: Scene) {
      const a = scene.assets[scene.target.asset];
      const key = a ? a.src : '';
      if (key === posterKey) return;
      posterKey = key;
      if (!a) return;
      const setR = (r: number) => {
        poster.scale.set(1, r, 1);
        edge.scale.set(1, r, 1);
      };
      setR(a.w ? a.h / a.w : 1);
      loader.load(a.src, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        posterMat.map?.dispose();
        posterMat.map = t;
        posterMat.needsUpdate = true;
        const im = t.image as HTMLImageElement | undefined;
        if (im && im.width) setR(im.height / im.width);
      });
    }

    // ---------- 热点编号 ----------
    let markerIds = '';
    function buildMarkers(scene: Scene) {
      const mk = markerRef.current;
      if (!mk) return;
      const fl = store.getState().flashIds;
      const ids = scene.objects.filter((o) => isInteractive(o) || fl.includes(o.id)).map((o) => o.id);
      if (ids.join() === markerIds) return;
      markerIds = ids.join();
      mk.innerHTML = '';
      ids.forEach((id, i) => {
        const b = document.createElement('button');
        b.className = 'vp-marker';
        b.dataset.id = id;
        b.textContent = String(i + 1);
        b.onclick = (e) => {
          e.stopPropagation();
          store.getState().select(id);
        };
        mk.appendChild(b);
      });
    }

    function applySelection() {
      const s = store.getState();
      const it = s.selectedId ? rt.itemOf(s.selectedId) : undefined;
      if (it && !s.playing && !it.def.locked && !it.def.hidden) {
        tc.attach(it.g);
        box.setFromObject(it.g);
        box.visible = true;
      } else {
        tc.detach();
        box.visible = false;
      }
    }

    // ---------- 拖动手柄 → 写回数据 ----------
    tc.addEventListener('dragging-changed', (e) => {
      const dragging = !!(e as unknown as { value: boolean }).value;
      orbit.enabled = !dragging;
      if (!dragging) store.getState().commit();
    });
    tc.addEventListener('objectChange', () => {
      const s = store.getState();
      const id = s.selectedId;
      const it = id ? rt.itemOf(id) : undefined;
      if (!id || !it) return;
      const g = it.g;
      if (s.snap && tc.getMode() === 'translate') {
        if (Math.abs(g.position.x) < 0.015) g.position.x = 0;
        if (Math.abs(g.position.y) < 0.015) g.position.y = 0;
      }
      const before = it.def.position;
      if (s.lockScale && tc.getMode() === 'scale') {
        const a = String(tc.axis || 'X').charAt(0).toLowerCase();
        const k = a === 'y' ? 'y' : a === 'z' ? 'z' : 'x';
        const v = g.scale[k] || g.scale.x;
        g.scale.set(v, v, v);
      }
      s.patchObject(id, {
        position: [r3(g.position.x), r3(g.position.y), r3(g.position.z)],
        rotation: [r1(g.rotation.x / DEG), r1(g.rotation.y / DEG), r1(g.rotation.z / DEG)],
        scale: [r3(g.scale.x), r3(g.scale.y), r3(g.scale.z)],
      }, false);
      const others = s.selectedIds.filter((x) => x !== id);
      if (others.length && tc.getMode() === 'translate') {
        const dx = g.position.x - before[0], dy = g.position.y - before[1], dz = g.position.z - before[2];
        if (dx || dy || dz) {
          store.getState().patchObjects(others, (o) => (o.locked ? {} : { position: [r3(o.position[0] + dx), r3(o.position[1] + dy), r3(o.position[2] + dz)] }), false);
        }
      }
    });

    // ---------- 点选 ----------
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    function setRay(cx: number, cy: number) {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
    }
    function groundAt(cx: number, cy: number): [number, number] {
      setRay(cx, cy);
      const p = new THREE.Vector3();
      if (!ray.ray.intersectPlane(groundPlane, p)) return [0, 0];
      anchor.worldToLocal(p);
      return [r3(p.x), r3(p.y)];
    }
    let down: { x: number; y: number; axis: string | null; b: number } | null = null;
    const el = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, axis: tc.axis, b: e.button };
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const d = down;
      down = null;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4 || d.axis || d.b !== 0) return;
      setRay(e.clientX, e.clientY);
      const s = store.getState();
      if (s.playing) {
        const def = rt.pick(ray);
        if (def) rt.trigger(def, { x: e.clientX, y: e.clientY });
        return;
      }
      const def = rt.pick(ray, true);
      const add = e.shiftKey || e.ctrlKey || e.metaKey;
      if (def) s.select(def.id, add);
      else if (!add) s.select(null);
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);

    // ---------- 尺寸 ----------
    function resize() {
      const w = host!.clientWidth, h = host!.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.setViewOffset(w, h, w > 900 ? (RIGHT_PANEL - LEFT_PANEL) / 2 : 0, 0, w, h);
      camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // ---------- 每帧：渲染 + 编号 + 连接线 ----------
    const v3 = new THREE.Vector3();
    function project(o: THREE.Object3D) {
      o.getWorldPosition(v3);
      v3.project(camera);
      return { x: ((v3.x + 1) / 2) * host!.clientWidth, y: ((1 - v3.y) / 2) * host!.clientHeight, behind: v3.z > 1 };
    }
    function overlay() {
      const s = store.getState();
      const mk = markerRef.current;
      if (mk) {
        mk.style.display = s.playing ? 'none' : '';
        Array.from(mk.children).forEach((node) => {
          const b = node as HTMLElement;
          const it = rt.itemOf(b.dataset.id || '');
          if (!it) {
            b.style.display = 'none';
            return;
          }
          const p = project(it.g);
          b.style.display = p.behind ? 'none' : '';
          b.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
          b.classList.toggle('is-active', b.dataset.id === s.selectedId || s.selectedIds.includes(b.dataset.id || ''));
          b.classList.toggle('is-flash', s.flashIds.includes(b.dataset.id || ''));
        });
      }
      const path = pathRef.current, dot = dotRef.current;
      if (!path || !dot) return;
      const it = s.selectedId && !s.playing ? rt.itemOf(s.selectedId) : undefined;
      const w = host!.clientWidth;
      if (!it || w < 900) {
        path.setAttribute('d', '');
        dot.setAttribute('r', '0');
        return;
      }
      const p = project(it.g);
      const tx = w - RIGHT_PANEL, ty = 96, mx = (p.x + tx) / 2;
      path.setAttribute('d', `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} C ${mx.toFixed(1)} ${p.y.toFixed(1)}, ${mx.toFixed(1)} ${ty}, ${tx} ${ty}`);
      dot.setAttribute('cx', p.x.toFixed(1));
      dot.setAttribute('cy', p.y.toFixed(1));
      dot.setAttribute('r', '5');
    }
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      orbit.update();
      rt.update(performance.now(), camera);
      if (box.visible) box.update();
      renderer.render(world, camera);
      overlay();
    };

    // ---------- 订阅编辑器状态 ----------
    const unsub = store.subscribe((s, p) => {
      if (s.scene && s.scene !== p.scene) {
        rt.sync(s.scene);
        updatePoster(s.scene);
        buildMarkers(s.scene);
      }
      if (s.lang !== p.lang) rt.refreshLabels();
      if (s.flashIds !== p.flashIds && s.scene) { markerIds = ''; buildMarkers(s.scene); }
      if (s.tool !== p.tool) tc.setMode(s.tool);
      if (s.snap !== p.snap) applySnap(s.snap);
      if (s.space !== p.space) tc.setSpace(s.space);
      if (s.showGrid !== p.showGrid) {
        grid.visible = s.showGrid;
        ring.visible = s.showGrid;
      }
      if (s.showPoster !== p.showPoster) poster.visible = s.showPoster;
      if (s.playing !== p.playing) {
        if (s.playing) rt.start();
        else {
          rt.stop();
          window.speechSynthesis?.cancel();
        }
      }
      if (s.selectedId !== p.selectedId || s.selectedIds !== p.selectedIds || s.playing !== p.playing || s.scene !== p.scene) applySelection();
    });

    const setView = (v: CameraView) => {
      camera.position.set(...VIEWS[v]);
      orbit.target.set(0, 0, 0);
      orbit.update();
    };
    apiRef.current = {
      setView,
      zoom: (f) => {
        const off = camera.position.clone().sub(orbit.target).multiplyScalar(f);
        if (off.length() < 0.2 || off.length() > 8) return;
        camera.position.copy(orbit.target).add(off);
      },
      focusSelected: () => {
        const s = store.getState();
        const it = s.selectedId ? rt.itemOf(s.selectedId) : undefined;
        if (!it) return;
        const p = new THREE.Vector3();
        it.g.getWorldPosition(p);
        const off = camera.position.clone().sub(orbit.target).setLength(Math.max(0.5, it.def.scale[0] * 3));
        orbit.target.copy(p);
        camera.position.copy(p).add(off);
      },
      groundAt,
    };

    function applySnap(on: boolean) {
      tc.setTranslationSnap(on ? 0.005 : null);
      tc.setRotationSnap(on ? 15 * DEG : null);
      tc.setScaleSnap(on ? 0.01 : null);
    }
    const st0 = store.getState();
    applySnap(st0.snap);
    tc.setMode(st0.tool);
    tc.setSpace(st0.space);
    grid.visible = st0.showGrid;
    poster.visible = st0.showPoster;
    updatePoster(initial);
    buildMarkers(initial);
    setView('persp');
    applySelection();
    loop();

    return () => {
      cancelAnimationFrame(raf);
      unsub();
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      tc.detach();
      tc.dispose();
      orbit.dispose();
      rt.dispose();
      posterMat.map?.dispose();
      renderer.dispose();
      el.remove();
      apiRef.current = null;
    };
  }, []);

  const showDrop = (v: boolean) => {
    if (dropRef.current) dropRef.current.style.opacity = v ? '1' : '0';
  };

  return (
    <div
      ref={hostRef}
      className="absolute inset-0"
      onDragOver={(e) => {
        const types = Array.from(e.dataTransfer.types);
        if (types.includes(DND_ASSET) || types.includes(DND_SPOT)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          showDrop(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) showDrop(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        showDrop(false);
        const at = apiRef.current?.groundAt(e.clientX, e.clientY) ?? [0, 0];
        const aid = e.dataTransfer.getData(DND_ASSET);
        const sp = e.dataTransfer.getData(DND_SPOT);
        if (aid) addAssetObject(aid, at);
        else if (e.dataTransfer.types.includes(DND_SPOT)) addLabelObject(sp === '_' ? '' : sp, at);
      }}
    >
      <svg className="pointer-events-none absolute inset-0 h-full w-full">
        <path ref={pathRef} fill="none" stroke="#1f6bff" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0" />
        <circle ref={dotRef} r="0" fill="#1f6bff" stroke="#fff" strokeWidth="2.5" />
      </svg>
      <div ref={markerRef} className="pointer-events-none absolute inset-0" />
      <div
        ref={dropRef}
        className="pointer-events-none absolute inset-6 grid place-items-center rounded-3xl border-2 border-dashed border-primary bg-primary/5 text-sm font-semibold text-primary opacity-0 transition-opacity"
      >
        松开鼠标，放到这个位置
      </div>
    </div>
  );
});
