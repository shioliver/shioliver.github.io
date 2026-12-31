/* =====================================================================
   粒子与光效：在物体自己的 1×1×1 空间里生成（z 向上，离开海报方向），
   物体的位置 / 旋转 / 缩放同样生效。编辑器和手机端共用。
   ===================================================================== */
import * as THREE from 'three';
import type { EffectParams } from '@/types/scene';

export interface EffectHandle {
  group: THREE.Group;
  tick: (dt: number) => void;
  dispose: () => void;
}

const texCache = new Map<string, THREE.Texture>();
function spriteTex(kind: 'dot' | 'star' | 'petal' | 'square'): THREE.Texture {
  const hit = texCache.get(kind);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  if (kind === 'dot') {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.45, 'rgba(255,255,255,.85)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  } else if (kind === 'star') {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.2, 'rgba(255,255,255,.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(255,255,255,.9)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(32, 2); g.lineTo(32, 62); g.moveTo(2, 32); g.lineTo(62, 32);
    g.stroke();
  } else if (kind === 'petal') {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(32, 32, 26, 14, Math.PI / 5, 0, Math.PI * 2);
    g.fill();
  } else {
    g.fillStyle = '#ffffff';
    g.fillRect(14, 22, 36, 20);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(kind, t);
  return t;
}

const CONFETTI = ['#ff5a5f', '#ffb400', '#00a699', '#1f6bff', '#a259ff', '#ff8fab'];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** 飘落类：雪花 / 花瓣 / 星光 / 彩带 */
function falling(p: EffectParams): EffectHandle {
  const n = p.count;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = new Float32Array(n * 3), phase = new Float32Array(n);
  const base = new THREE.Color(p.color), tmp = new THREE.Color();
  const kind = p.preset;
  for (let i = 0; i < n; i++) {
    pos[i * 3] = rnd(-0.5, 0.5);
    pos[i * 3 + 1] = rnd(-0.5, 0.5);
    pos[i * 3 + 2] = rnd(0, 1);
    const fall = kind === 'sparkle' ? rnd(-0.03, 0.06) : kind === 'snow' ? rnd(0.06, 0.14) : rnd(0.1, 0.22);
    vel[i * 3] = rnd(-0.03, 0.03);
    vel[i * 3 + 1] = rnd(-0.03, 0.03);
    vel[i * 3 + 2] = kind === 'sparkle' ? fall : -fall;
    phase[i] = Math.random() * Math.PI * 2;
    if (kind === 'confetti') tmp.set(CONFETTI[i % CONFETTI.length]);
    else if (kind === 'petals') tmp.copy(base).offsetHSL(rnd(-0.03, 0.03), 0, rnd(-0.08, 0.08));
    else tmp.copy(base);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const size = (kind === 'snow' ? 0.035 : kind === 'sparkle' ? 0.045 : 0.05) * p.size;
  const mat = new THREE.PointsMaterial({
    size, map: spriteTex(kind === 'snow' ? 'dot' : kind === 'sparkle' ? 'star' : kind === 'petals' ? 'petal' : 'square'),
    vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true,
    blending: kind === 'sparkle' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.raycast = () => undefined;
  const group = new THREE.Group();
  group.add(pts);
  let t = 0;
  return {
    group,
    tick(dt) {
      t += dt * p.speed;
      const a = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        const k = i * 3, ph = phase[i];
        pos[k] += (vel[k] + Math.sin(t * 1.3 + ph) * 0.04) * dt * p.speed;
        pos[k + 1] += (vel[k + 1] + Math.cos(t * 1.1 + ph) * 0.03) * dt * p.speed;
        pos[k + 2] += vel[k + 2] * dt * p.speed;
        if (pos[k + 2] < 0 || pos[k + 2] > 1 || Math.abs(pos[k]) > 0.6 || Math.abs(pos[k + 1]) > 0.6) {
          pos[k] = rnd(-0.5, 0.5);
          pos[k + 1] = rnd(-0.5, 0.5);
          pos[k + 2] = vel[k + 2] < 0 ? 1 : 0;
        }
      }
      a.needsUpdate = true;
      if (kind === 'sparkle') mat.size = size * (0.85 + Math.sin(t * 4) * 0.15);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** 烟花：每隔一段时间在空中炸开 */
function fireworks(p: EffectParams): EffectHandle {
  const per = Math.max(30, Math.round(p.count / 2));
  const shells = 3, n = per * shells;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(shells);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 0.04 * p.size, map: spriteTex('dot'), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  pts.raycast = () => undefined;
  const group = new THREE.Group();
  group.add(pts);
  const base = new THREE.Color(p.color), c = new THREE.Color();
  function launch(s: number) {
    const cx = rnd(-0.3, 0.3), cy = rnd(-0.3, 0.3), cz = rnd(0.55, 0.85);
    c.copy(base).offsetHSL(rnd(-0.15, 0.15), 0, 0);
    for (let j = 0; j < per; j++) {
      const i = (s * per + j) * 3;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(rnd(-1, 1)), sp = rnd(0.25, 0.4);
      pos[i] = cx; pos[i + 1] = cy; pos[i + 2] = cz;
      vel[i] = Math.sin(ph) * Math.cos(th) * sp;
      vel[i + 1] = Math.sin(ph) * Math.sin(th) * sp;
      vel[i + 2] = Math.cos(ph) * sp;
      col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b;
    }
    life[s] = 0;
  }
  for (let s = 0; s < shells; s++) life[s] = -s * 0.6;
  return {
    group,
    tick(dt) {
      const d = dt * p.speed;
      for (let s = 0; s < shells; s++) {
        life[s] += d;
        if (life[s] >= 1.8) launch(s);
        if (life[s] < 0) continue;
        const fade = Math.max(0, 1 - life[s] / 1.6);
        for (let j = 0; j < per; j++) {
          const i = (s * per + j) * 3;
          vel[i + 2] -= 0.25 * d;
          vel[i] *= 0.985; vel[i + 1] *= 0.985;
          pos[i] += vel[i] * d; pos[i + 1] += vel[i + 1] * d; pos[i + 2] += vel[i + 2] * d;
          col[i] *= 0.985 + 0.015 * fade; col[i + 1] *= 0.985 + 0.015 * fade; col[i + 2] *= 0.985 + 0.015 * fade;
        }
      }
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** 光圈：从中心向外扩散的发光圆环 */
function rings(p: EffectParams): EffectHandle {
  const group = new THREE.Group();
  const geo = new THREE.RingGeometry(0.46, 0.5, 64);
  const items = [0, 1, 2].map((i) => {
    const mat = new THREE.MeshBasicMaterial({ color: p.color, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(geo, mat);
    m.raycast = () => undefined;
    m.position.z = 0.01;
    group.add(m);
    return { m, mat, off: i / 3 };
  });
  let t = 0;
  return {
    group,
    tick(dt) {
      t += dt * p.speed * 0.5;
      items.forEach((it) => {
        const k = (t + it.off) % 1;
        it.m.scale.setScalar(0.15 + k * 0.85 * p.size);
        it.mat.opacity = (1 - k) * 0.9;
      });
    },
    dispose() {
      geo.dispose();
      items.forEach((it) => it.mat.dispose());
    },
  };
}

/** 光柱：从海报向上的柔光柱 */
function beam(p: EffectParams): EffectHandle {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.7, 'rgba(255,255,255,.55)');
  gr.addColorStop(1, 'rgba(255,255,255,.95)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  const geo = new THREE.CylinderGeometry(0.22 * p.size, 0.3 * p.size, 1, 48, 1, true);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, 0.5);
  const mat = new THREE.MeshBasicMaterial({ color: p.color, map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const m = new THREE.Mesh(geo, mat);
  m.raycast = () => undefined;
  const group = new THREE.Group();
  group.add(m);
  const motes = falling({ ...p, preset: 'sparkle', count: Math.round(p.count / 3), size: p.size * 0.6 });
  motes.group.scale.set(0.45 * p.size, 0.45 * p.size, 1);
  group.add(motes.group);
  let t = 0;
  return {
    group,
    tick(dt) {
      t += dt * p.speed;
      m.rotation.z = t * 0.4;
      mat.opacity = 0.75 + Math.sin(t * 2.2) * 0.2;
      motes.tick(dt);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      tex.dispose();
      motes.dispose();
    },
  };
}

export function createEffect(p: EffectParams): EffectHandle {
  switch (p.preset) {
    case 'fireworks': return fireworks(p);
    case 'ring': return rings(p);
    case 'beam': return beam(p);
    default: return falling(p);
  }
}

/** 编辑器里显示的特效占位框（便于点选），手机端不显示 */
export function effectBadge(text: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(124,92,255,.9)';
  g.setLineDash([14, 10]);
  g.lineWidth = 6;
  g.strokeRect(6, 6, 244, 244);
  g.fillStyle = 'rgba(124,92,255,.10)';
  g.fillRect(6, 6, 244, 244);
  g.font = '600 34px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(91,70,200,.95)';
  g.fillText(text, 128, 128);
  return c;
}
