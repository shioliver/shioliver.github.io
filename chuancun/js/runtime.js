/* =====================================================================
   川村 AR 场景运行时（编辑器和手机导览页共用同一份代码）
   - 场景数据：scene.json（物体、素材、动画、点击交互、讲解词）
   - 坐标约定：以识别图（海报）中心为原点，海报宽度 = 1
       x 向右，y 向海报上方，z 垂直海报朝外（“高度”）
     这与 MindAR 的锚点坐标完全一致，所以编辑器里的摆放 = 扫码后的效果
   ===================================================================== */
export const DEG = Math.PI / 180;
export const LANG_KEYS = ['zh', 'en', 'fr', 'pt', 'ar'];
export const ENTER_TYPES = { none: '无', fade: '淡入', pop: '弹出', rise: '从下升起', drop: '从上落下', spin: '旋转出现', unfold: '从平放展开立起' };
export const LOOP_TYPES = { none: '无', bob: '上下浮动', spin: '原地旋转', pulse: '呼吸缩放', sway: '左右摇摆' };
export const ACTIONS = { none: '无', card: '弹出卡片到屏幕（+讲解）', narrate: '播放讲解', show: '显示物体', hide: '隐藏物体', toggle: '显示 / 隐藏切换', link: '打开链接' };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOutBack = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const easeOut = x => 1 - Math.pow(1 - x, 3);

export function resolveSrc(src) { return (window.__ASSETS && window.__ASSETS[src]) || src; }
export function newId(p = 'obj') { return p + '_' + Math.random().toString(36).slice(2, 8); }
export function hashStr(s) {
  s = String(s || ''); let h = 2166136261 >>> 0; const step = Math.max(1, Math.floor(s.length / 20000));
  for (let i = 0; i < s.length; i += step) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36) + s.length.toString(36);
}

/* 本机存储（编辑器草稿、识别数据缓存）。同一网站下编辑器与导览页共用 */
export const idb = {
  _db: null,
  open() {
    if (!this._db) this._db = new Promise((res, rej) => {
      const r = indexedDB.open('chuancun-ar', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return this._db;
  },
  async get(k) { try { const db = await this.open(); return await new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); }); } catch (e) { return null; } },
  async set(k, v) { try { const db = await this.open(); await new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); return true; } catch (e) { return false; } },
  async del(k) { try { const db = await this.open(); await new Promise(res => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = res; tx.onerror = res; }); } catch (e) {} }
};

export function normalizeObject(o = {}) {
  const d = Object.assign({ id: newId(), name: '物体', type: 'image', asset: '', text: {}, icon: '', color: '',
    position: [0, 0, 0.1], rotation: [0, 0, 0], scale: [0.3, 0.3, 0.3], opacity: 1, visible: true, billboard: false, list: false }, o);
  d.anim = Object.assign({ enter: 'pop', delay: 0, duration: 0.6, loop: 'none', speed: 1, amp: 1 }, o.anim || {});
  d.click = Object.assign({ action: 'none', card: '', spot: '', targets: [], url: '' }, o.click || {});
  d.text = d.text || {};
  ['position', 'rotation', 'scale'].forEach(k => { const v = d[k] || []; d[k] = [0, 1, 2].map(i => Number(v[i]) || 0); });
  return d;
}
export function normalizeScene(sc) {
  sc = sc || {};
  sc.version = 1;
  sc.settings = Object.assign({ name: '川村 AR 导览', printWidth: 0.6 }, sc.settings || {});
  sc.assets = sc.assets || {};
  sc.target = Object.assign({ asset: 'map', mind: '', mindHash: '' }, sc.target || {});
  sc.narration = sc.narration || {};
  sc.narration.spots = sc.narration.spots || [];
  if (sc.narration.intro == null) sc.narration.intro = '';
  sc.objects = (sc.objects || []).map(normalizeObject);
  return sc;
}

/* 文字标签（气泡）画布 */
const FONT = '-apple-system,"PingFang SC","Microsoft YaHei","Hiragino Sans","Noto Sans","Segoe UI","Geeza Pro","Noto Naskh Arabic",sans-serif';
export function labelCanvas(text, icon, color, active) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), F = 44;
  g.font = `800 ${F}px ${FONT}`;
  const tw = Math.min(900, g.measureText(text).width);
  const bh = 84, r = bh / 2, W = Math.ceil(tw + bh + 44), H = bh + 12 + 30;
  c.width = W; c.height = H;
  const x0 = 6, y0 = 6, w = W - 12;
  g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  g.beginPath(); g.moveTo(x0 + r, y0); g.lineTo(x0 + w - r, y0); g.arc(x0 + w - r, y0 + r, r, -Math.PI / 2, Math.PI / 2);
  g.lineTo(x0 + r, y0 + bh); g.arc(x0 + r, y0 + r, r, Math.PI / 2, -Math.PI / 2); g.closePath();
  g.fillStyle = active ? color : '#fffaf0'; g.fill(); g.shadowColor = 'transparent';
  g.lineWidth = 6; g.strokeStyle = color; g.stroke();
  g.beginPath(); g.moveTo(W / 2 - 14, y0 + bh); g.lineTo(W / 2 + 14, y0 + bh); g.lineTo(W / 2, H - 4); g.closePath(); g.fillStyle = color; g.fill();
  g.beginPath(); g.arc(x0 + r, y0 + r, r - 9, 0, Math.PI * 2); g.fillStyle = active ? '#fff' : color; g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${F - 8}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.fillStyle = '#000';
  g.fillText(icon || '📍', x0 + r, y0 + r + 2);
  g.font = `800 ${F}px ${FONT}`; g.fillStyle = active ? '#fff' : '#244a2f';
  g.fillText(text, (x0 + bh + 4 + W - 6 - 14) / 2, y0 + r + 2, tw + 4);
  return c;
}

/* ---------------------------------------------------------------------
   createRuntime：把场景数据变成 three.js 物体
   opts.mode = 'edit'（编辑器静态摆放）| 'play'（播放动画、响应点击）
   --------------------------------------------------------------------- */
export function createRuntime(THREE, scene, opts = {}) {
  const editMode = opts.mode === 'edit';
  const getLang = opts.getLang || (() => 'zh');
  const root = new THREE.Group(); root.name = 'sceneRoot';
  const items = new Map();
  const loader = new THREE.TextureLoader();
  const cache = new Map();
  const geo = new THREE.PlaneGeometry(1, 1);
  const Z = new THREE.Vector3(0, 0, 1), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qz = new THREE.Quaternion();
  let t0 = performance.now(), playing = !editMode, activeId = '';

  function tex(src, cb) {
    const url = resolveSrc(src); if (!url) return;
    let e = cache.get(url);
    if (!e) {
      e = { t: null, cbs: [] }; cache.set(url, e);
      loader.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; e.t = t; e.cbs.forEach(f => f(t)); e.cbs = []; }, undefined, () => {});
    }
    if (e.t) cb(e.t); else e.cbs.push(cb);
  }
  const spot = id => (scene.narration && scene.narration.spots || []).find(s => s.id === id);
  function labelInfo(d) {
    const lang = getLang(), sp = spot(d.click.spot);
    const text = (d.text && d.text[lang]) || (sp && (sp.name[lang] || sp.name.zh)) || (d.text && d.text.zh) || d.name;
    return { text, icon: d.icon || (sp && sp.icon) || '📍', color: d.color || (sp && sp.color) || '#2f8f5b' };
  }
  function setAspect(it, r) { it.aspect = r || 1; it.mesh.scale.set(1, it.aspect, 1); }
  function content(it) {
    const d = it.def;
    if (d.type === 'label') {
      const L = labelInfo(d), act = activeId === d.id, key = L.text + '|' + L.icon + '|' + L.color + '|' + act;
      if (key === it.key) return; it.key = key;
      const c = labelCanvas(L.text, L.icon, L.color, act);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      if (it.mat.map && it.ownMap) it.mat.map.dispose();
      it.mat.map = tx; it.ownMap = true; it.mat.depthTest = false; it.mesh.renderOrder = 10; it.mat.needsUpdate = true;
      setAspect(it, c.height / c.width); return;
    }
    const aid = d.asset, a = scene.assets[aid];
    it.mesh.renderOrder = 0; it.mat.depthTest = true;
    if (!a) { it.mat.map = null; it.mat.color.set(0xcccccc); it.mat.needsUpdate = true; return; }
    it.mat.color.set(0xffffff);
    if (a.w && a.h) setAspect(it, a.h / a.w);
    tex(a.src, t => {
      if (it.def.asset !== aid || items.get(d.id) !== it) return;
      it.mat.map = t; it.ownMap = false; it.mat.needsUpdate = true;
      const im = t.image; if (im && im.width) setAspect(it, im.height / im.width);
    });
  }
  function base(it) {
    const d = it.def;
    it.g.position.set(d.position[0], d.position[1], d.position[2]);
    it.g.rotation.set(d.rotation[0] * DEG, d.rotation[1] * DEG, d.rotation[2] * DEG);
    it.g.scale.set(d.scale[0] || 1e-3, d.scale[1] || 1e-3, d.scale[2] || 1e-3);
  }
  function build(def) {
    const g = new THREE.Group(); g.name = def.id; g.userData.id = def.id;
    const mat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, alphaTest: 0.02 });
    const mesh = new THREE.Mesh(geo, mat); mesh.userData.id = def.id; g.add(mesh);
    const it = { def, g, mesh, mat, aspect: 1, key: '', shown: def.visible !== false, startAt: 0 };
    items.set(def.id, it); root.add(g); content(it); base(it);
    return it;
  }
  function face(it, cam, rz) {
    it.g.parent.getWorldQuaternion(qa); cam.getWorldQuaternion(qb);
    it.g.quaternion.copy(qa.invert().multiply(qb));
    if (rz) { qz.setFromAxisAngle(Z, rz); it.g.quaternion.multiply(qz); }
  }
  function update(now, cam) {
    const t = (now - t0) / 1000;
    items.forEach(it => {
      const d = it.def, A = d.anim;
      if (!playing) {   // 编辑状态：静态摆放，初始隐藏的物体半透明显示
        it.g.visible = true;
        it.mat.opacity = (d.opacity ?? 1) * (d.visible === false ? 0.35 : 1);
        if (d.billboard && cam) face(it, cam, 0);
        return;
      }
      if (!it.shown) { it.g.visible = false; return; }
      const local = t - it.startAt - (A.delay || 0);
      const hasEnter = A.enter && A.enter !== 'none';
      if (hasEnter && local < 0) { it.g.visible = false; return; }
      it.g.visible = true; base(it);
      const p = hasEnter ? clamp(local / Math.max(0.05, A.duration || 0.6), 0, 1) : 1;
      let op = 1, s = 1, dz = 0, rz = 0;
      switch (hasEnter ? A.enter : '') {
        case 'fade': op = easeOut(p); break;
        case 'pop': s = Math.max(0.001, easeOutBack(p)); op = clamp(p * 3, 0, 1); break;
        case 'rise': dz = -(1 - easeOut(p)) * 0.25; op = clamp(p * 2, 0, 1); break;
        case 'drop': dz = (1 - easeOut(p)) * 0.35; op = clamp(p * 2, 0, 1); break;
        case 'spin': rz = (1 - easeOut(p)) * -Math.PI * 1.2; s = 0.3 + 0.7 * easeOutBack(p); op = clamp(p * 2.5, 0, 1); break;
        case 'unfold': it.g.rotation.x = d.rotation[0] * DEG * easeOutBack(p); op = clamp(p * 3, 0, 1); break;
      }
      const lt = Math.max(0, local), sp = A.speed || 1, am = A.amp == null ? 1 : A.amp;
      switch (A.loop) {
        case 'bob': dz += Math.sin(lt * 2.2 * sp) * 0.015 * am; break;
        case 'spin': rz += lt * 1.2 * sp; break;
        case 'pulse': s *= 1 + Math.sin(lt * 3 * sp) * 0.05 * am; break;
        case 'sway': rz += Math.sin(lt * 2 * sp) * 0.12 * am; break;
      }
      it.g.position.z += dz;
      if (s !== 1) it.g.scale.multiplyScalar(s);
      if (d.billboard && cam) face(it, cam, rz);
      else if (rz) { qz.setFromAxisAngle(Z, rz); it.g.quaternion.premultiply(qz); }
      it.mat.opacity = (d.opacity ?? 1) * op;
    });
  }
  function start() { t0 = performance.now(); playing = true; items.forEach(it => { it.shown = it.def.visible !== false; it.startAt = 0; }); }
  function stop() { playing = false; items.forEach(it => { base(it); it.g.visible = true; }); }
  function setShown(id, v) { const it = items.get(id); if (!it) return; it.shown = v; if (v) it.startAt = (performance.now() - t0) / 1000; }
  function pick(ray, all) {
    const ms = []; items.forEach(it => { if (all || (it.g.visible && it.shown)) ms.push(it.mesh); });
    const hits = ray.intersectObjects(ms, false); if (!hits.length) return null;
    if (all) return items.get(hits[0].object.userData.id).def;
    const h = hits.find(x => { const d = items.get(x.object.userData.id).def; return d.click.action !== 'none' || d.click.spot; });
    return h ? items.get(h.object.userData.id).def : null;
  }
  function trigger(def, extra) {
    const c = def.click || {};
    if (c.action === 'show' || c.action === 'hide' || c.action === 'toggle')
      (c.targets || []).forEach(id => { const it = items.get(id); if (it) setShown(id, c.action === 'show' ? true : c.action === 'hide' ? false : !it.shown); });
    if (opts.onAction) opts.onAction(def, c, extra);
  }
  function add(def) { return build(def); }
  function remove(id) { const it = items.get(id); if (!it) return; root.remove(it.g); if (it.ownMap && it.mat.map) it.mat.map.dispose(); it.mat.dispose(); items.delete(id); }
  function refresh(id) { const it = items.get(id); if (!it) return; it.key = ''; content(it); base(it); }
  function rebuild() { [...items.keys()].forEach(remove); scene.objects.forEach(build); }
  function setLang() { items.forEach(it => { if (it.def.type === 'label') content(it); }); }
  function setActive(id) { activeId = id || ''; items.forEach(it => { if (it.def.type === 'label') content(it); }); }
  function dispose() { [...items.keys()].forEach(remove); cache.forEach(e => e.t && e.t.dispose()); cache.clear(); }
  rebuild();
  return { root, items, update, start, stop, pick, trigger, setShown, add, remove, refresh, rebuild, setLang, setActive, dispose, get playing() { return playing; } };
}
