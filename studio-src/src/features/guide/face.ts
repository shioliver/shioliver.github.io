/* =====================================================================
   人脸 AR：前置相机 + MediaPipe 人脸跟踪。
   场景坐标以脸为中心：宽度 1 = 15 厘米（约一张脸宽），x 向右、y 向上、z 朝前（朝镜头）。
   ===================================================================== */
import * as THREE from 'three';
import { createRuntime } from '@/features/scene/runtime';
import { assetBase } from '@/config/env';
import type { Stage, StageOptions } from './stages';

const FACE_CM = 15;
const CDN_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const CDN_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

type Landmarker = {
  detectForVideo(v: HTMLVideoElement, ts: number): { facialTransformationMatrixes?: { data: number[] | Float32Array }[] };
  close(): void;
};

async function createLandmarker(onProgress: (p: number) => void): Promise<Landmarker> {
  const vision = await import('@mediapipe/tasks-vision');
  onProgress(30);
  const make = async (wasm: string, model: string, delegate: 'GPU' | 'CPU') => {
    const fileset = await vision.FilesetResolver.forVisionTasks(wasm);
    onProgress(60);
    return (await vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: model, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFacialTransformationMatrixes: true,
      outputFaceBlendshapes: false,
    })) as unknown as Landmarker;
  };
  const local = [assetBase('mediapipe/wasm'), assetBase('mediapipe/face_landmarker.task')] as const;
  const tries: [string, string, 'GPU' | 'CPU'][] = [[local[0], local[1], 'GPU'], [local[0], local[1], 'CPU'], [CDN_WASM, CDN_MODEL, 'GPU']];
  let err: unknown;
  for (const [w, m, d] of tries) {
    try {
      return await make(w, m, d);
    } catch (e) {
      err = e;
    }
  }
  throw err instanceof Error ? err : new Error('face-model');
}

export async function startFaceStage(
  container: HTMLElement,
  o: StageOptions & { onFound: () => void; onLost: () => void; onProgress: (p: number) => void },
): Promise<Stage> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('nomedia');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  o.onProgress(15);
  container.innerHTML = '';
  // 自拍画面：视频和 3D 画面一起镜像
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scaleX(-1)';
  container.appendChild(wrap);
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.autoplay = true;
  video.setAttribute('playsinline', '');
  video.srcObject = stream;
  video.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:fill';
  wrap.appendChild(video);
  await video.play().catch(() => undefined);
  await new Promise<void>((res) => {
    if (video.videoWidth) return res();
    video.onloadedmetadata = () => res();
    window.setTimeout(res, 3000);
  });

  let landmarker: Landmarker;
  try {
    landmarker = await createLandmarker(o.onProgress);
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    container.innerHTML = '';
    throw e;
  }
  o.onProgress(95);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  wrap.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(0, 1, 2);
  scene.add(sun);
  // MediaPipe 的人脸坐标：相机在原点朝 -Z，垂直视角 63 度，单位厘米
  const camera = new THREE.PerspectiveCamera(63, 16 / 9, 1, 10000);
  const face = new THREE.Group();
  face.matrixAutoUpdate = false;
  face.visible = false;
  scene.add(face);
  const holder = new THREE.Group();
  holder.scale.setScalar(FACE_CM);
  face.add(holder);
  // 头部遮挡：看不见，但会挡住“在头后面”的部分（帽檐、耳饰更真实）
  const occ = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occ.scale.set(7.2, 9.2, 8.2);
  occ.position.set(0, 0.5, -3);
  occ.renderOrder = -1;
  face.add(occ);
  const rt = createRuntime(o.scene, { mode: 'play', getLang: o.getLang, onAction: o.onAction });
  holder.add(rt.root);

  function fit() {
    const cw = container.clientWidth || window.innerWidth, ch = container.clientHeight || window.innerHeight;
    const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
    const s = Math.max(cw / vw, ch / vh);
    wrap.style.width = `${Math.round(vw * s)}px`;
    wrap.style.height = `${Math.round(vh * s)}px`;
    renderer.setSize(Math.round(vw * s), Math.round(vh * s), false);
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
  }
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(container);
  video.addEventListener('resize', fit);

  let pending: ((c: HTMLCanvasElement) => void)[] = [];
  function afterRender() {
    if (!pending.length) return;
    const c = document.createElement('canvas');
    c.width = renderer.domElement.width;
    c.height = renderer.domElement.height;
    const g = c.getContext('2d');
    if (g) {
      g.translate(c.width, 0);
      g.scale(-1, 1);
      g.drawImage(video, 0, 0, c.width, c.height);
      g.drawImage(renderer.domElement, 0, 0, c.width, c.height);
    }
    // 只截取屏幕上看得到的部分
    const cw = container.clientWidth, ch = container.clientHeight, k = c.width / wrap.clientWidth;
    const out = document.createElement('canvas');
    out.width = Math.round(cw * k);
    out.height = Math.round(ch * k);
    out.getContext('2d')?.drawImage(c, (c.width - out.width) / 2, (c.height - out.height) / 2, out.width, out.height, 0, 0, out.width, out.height);
    const cbs = pending;
    pending = [];
    cbs.forEach((f) => f(out));
  }

  let seen = false, lastSeen = 0, raf = 0, lastTs = -1, disposed = false;
  const m = new THREE.Matrix4();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    if (video.readyState >= 2 && now !== lastTs) {
      lastTs = now;
      try {
        const res = landmarker.detectForVideo(video, now);
        const mat = res.facialTransformationMatrixes?.[0];
        if (mat) {
          m.fromArray(Array.from(mat.data));
          face.matrix.copy(m);
          face.matrixWorldNeedsUpdate = true;
          face.visible = true;
          lastSeen = now;
          if (!seen) {
            seen = true;
            rt.start();
            o.onFound();
          }
        }
      } catch {
        /* 偶发的帧错误忽略 */
      }
    }
    if (seen && now - lastSeen > 600) {
      face.visible = false;
      if (now - lastSeen > 3000) {
        seen = false;
        rt.pauseMedia();
        o.onLost();
      }
    }
    rt.update(now, camera);
    renderer.render(scene, camera);
    afterRender();
  };
  loop();

  // 点击：屏幕坐标是镜像的，换算回去再拾取
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const onTap = (e: MouseEvent) => {
    if (!o.canTap() || !face.visible) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(-(((e.clientX - r.left) / r.width) * 2 - 1), -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const def = rt.pick(ray);
    if (def) rt.trigger(def, { x: e.clientX, y: e.clientY });
  };
  container.addEventListener('click', onTap);

  return {
    rt,
    rts: [rt],
    setIndex: () => undefined,
    capture: () => new Promise<HTMLCanvasElement>((res) => pending.push(res)),
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      container.removeEventListener('click', onTap);
      try { landmarker.close(); } catch { /* ignore */ }
      stream.getTracks().forEach((t) => t.stop());
      rt.dispose();
      renderer.dispose();
      container.innerHTML = '';
    },
  };
}

/** 编辑器里用的人脸参考图（正面脸部轮廓，宽 = 15 厘米） */
export function faceGuideImage(): string {
  const W = 600, H = 600;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="100%" height="100%" fill="#eef3fb"/>
<g fill="none" stroke="#5b7fd6" stroke-width="6" stroke-linecap="round">
<ellipse cx="300" cy="300" rx="190" ry="245" fill="#f9e3d3" stroke="#d9a989"/>
<path d="M175 245 q45 -30 90 0 M335 245 q45 -30 90 0" stroke="#7a5a48"/>
<ellipse cx="220" cy="280" rx="34" ry="20" fill="#fff" stroke="#7a5a48"/><circle cx="220" cy="280" r="10" fill="#3b3b3b" stroke="none"/>
<ellipse cx="380" cy="280" rx="34" ry="20" fill="#fff" stroke="#7a5a48"/><circle cx="380" cy="280" r="10" fill="#3b3b3b" stroke="none"/>
<path d="M300 300 v70 q-20 12 0 16" stroke="#c98c6c"/>
<path d="M235 440 q65 40 130 0" stroke="#d9606a" stroke-width="8"/>
</g>
<text x="300" y="40" font-size="26" text-anchor="middle" fill="#5b7fd6" font-family="sans-serif">人脸参考（宽 15 厘米）</text>
</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
