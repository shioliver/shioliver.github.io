/* =====================================================================
   手机导览页（游客扫码打开）
   封面 → 点按钮打开相机 → 对准海报 → 识别成功自动进入导览
   内容全部来自已发布的场景（GET /public/scenes/{slug}）
   ===================================================================== */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Aperture, Camera, Compass, Minus, Plus, RotateCcw, ChevronLeft, ChevronRight, Layers, Loader2, Music, Pause, Play, ScanLine, Sparkles, VolumeX, X } from 'lucide-react';
import { usePublishedCollection, usePublishedScene, useScene } from '@/hooks/api';
import { api } from '@/api';
import { assetBase } from '@/config/env';
import { cn } from '@/lib/utils';
import { findSpot, isInteractive, objectLabel, type TapPoint } from '@/features/scene/runtime';
import { sceneLangs } from '@/features/scene/normalize';
import type { LangKey, Scene, SceneObject, Spot } from '@/types/scene';
import type { AnalyticsEventType } from '@/types/api';
import { GUIDE_LANGS, UI, detectLang, type UiKey } from '@/features/guide/i18n';
import { Narrator } from '@/features/guide/narrator';
import { isSpaceArSupported, loadArEngine, startArStage, startFloatStage, startSpaceStage, type SpaceStage, type Stage } from '@/features/guide/stages';
import { resolveCollectionTarget, resolveTargetSrc } from '@/features/guide/target';
import { SharePoster } from '@/features/guide/SharePoster';
import { WidgetOverlay, type WidgetState } from '@/features/guide/WidgetOverlay';
import { absoluteUrl } from '@/config/env';
import { accessState, hashPassword } from '@/lib/versions';
import { beam, burst } from '@/features/guide/fx';
import '@/features/guide/guide.css';

type Phase = 'cover' | 'ar' | 'float' | 'space';
interface CamState { kind: 'idle' | 'loading' | 'ok' | 'err'; key: UiKey; pct?: number; suffix?: string }
interface CardState { def: SceneObject; from?: TapPoint; n: number }

function LangPills({ lang, langs, onChange, className }: { lang: LangKey; langs: LangKey[]; onChange: (k: LangKey) => void; className?: string }) {
  if (langs.length < 2) return null;
  return (
    <div className={cn('flex gap-1', className)}>
      {GUIDE_LANGS.filter((l) => langs.includes(l.k)).map((l) => (
        <button
          key={l.k}
          onClick={(e) => { e.stopPropagation(); onChange(l.k); }}
          className={cn('h-8 flex-1 rounded-full px-2.5 text-xs font-semibold transition', l.k === lang ? 'bg-primary text-white shadow-float' : 'bg-white/90 text-slate-600')}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

function GenCard({ scene, def, lang }: { scene: Scene; def: SceneObject; lang: LangKey }) {
  const ta = scene.assets[scene.target.asset];
  const L = objectLabel(scene, def, lang);
  const sp = findSpot(scene, def.click.spot);
  const ar = ta && ta.w ? ta.h / ta.w : 1, z = 3.3, w = 1 / z;
  const u = def.position[0] + 0.5, v = 0.5 - def.position[1] / ar;
  const px = Math.max(0, Math.min(1, (u - w / 2) / (1 - w))) * 100, py = Math.max(0, Math.min(1, (v - 0.06 - w / 2) / (1 - w))) * 100;
  return (
    <div className="flex w-[min(86vw,46vh,420px)] flex-col gap-3 rounded-[28px] bg-white p-3 shadow-2xl ring-4 ring-white/70">
      <div className="-mt-7 self-center rounded-full bg-primary px-6 py-1.5 text-xl font-bold text-white shadow-float">{L.icon} {L.text}</div>
      <div className="aspect-[4/3] w-full rounded-2xl bg-no-repeat ring-1 ring-border" style={{ backgroundImage: ta ? `url("${ta.src}")` : undefined, backgroundSize: `${z * 100}% auto`, backgroundPosition: `${px}% ${py}%` }} />
      {sp?.tag && lang === 'zh' ? <div className="rounded-2xl bg-brand-50 px-4 py-2 text-sm font-medium text-brand-700">{sp.tag}</div> : null}
    </div>
  );
}

function CardOverlay({ scene, card, lang, fx, onClose, onStep }: { scene: Scene; card: CardState; lang: LangKey; fx: HTMLElement | null; onClose: () => void; onStep: (d: number) => void }) {
  const flyRef = useRef<HTMLDivElement>(null);
  const asset = scene.assets[card.def.click.card];
  useLayoutEffect(() => {
    const fly = flyRef.current;
    if (!fly) return;
    let cancelled = false;
    fly.style.opacity = '0';
    (async () => {
      const img = fly.querySelector('img');
      if (img) {
        try { await img.decode(); } catch { /* ignore */ }
      }
      if (cancelled) return;
      const r = fly.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const from = card.from ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.7 };
      if (fx) {
        beam(fx, from, { x: cx, y: cy });
        burst(fx, from.x, from.y, 10);
        window.setTimeout(() => burst(fx, cx, cy, 22), 520);
      }
      fly.style.opacity = '';
      fly.getAnimations().forEach((a) => a.cancel());
      fly.animate(
        [
          { transform: `translate(${from.x - cx}px,${from.y - cy}px) scale(.06) rotateX(72deg)`, opacity: 0 },
          { offset: 0.5, transform: 'translate(0px,-18px) scale(1.06) rotateX(-8deg)', opacity: 1 },
          { offset: 0.78, transform: 'translate(0px,4px) scale(.98) rotateX(3deg)', opacity: 1 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' },
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [card.n, card.from, fx]);
  return (
    <div className="absolute inset-0 z-30 bg-[radial-gradient(70%_55%_at_50%_40%,rgba(219,231,255,.25),rgba(11,18,32,.5))]" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="absolute inset-x-0 top-[calc(64px+env(safe-area-inset-top))] bottom-[calc(30vh+28px)] flex items-center justify-center" style={{ perspective: 1000 }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div ref={flyRef} className="relative" style={{ transformStyle: 'preserve-3d' }}>
          <div className="g-card-bob relative">
            {asset ? (
              <img src={asset.src} alt="" draggable={false} className="block h-auto max-h-[calc(70vh-120px)] w-auto max-w-[min(92vw,560px)] drop-shadow-[0_18px_26px_rgba(11,18,32,.4)]" />
            ) : (
              <GenCard scene={scene} def={card.def} lang={lang} />
            )}
            <div className="g-shine" />
          </div>
        </div>
      </div>
      <button aria-label="关闭" onClick={onClose} className="glass absolute top-[calc(70px+env(safe-area-inset-top))] right-3 grid size-10 place-items-center rounded-full shadow-soft"><X className="size-5" /></button>
      <button aria-label="上一个" onClick={() => onStep(-1)} className="glass absolute top-[40%] left-2 grid size-10 place-items-center rounded-full shadow-soft"><ChevronLeft className="size-5" /></button>
      <button aria-label="下一个" onClick={() => onStep(1)} className="glass absolute top-[40%] right-2 grid size-10 place-items-center rounded-full shadow-soft"><ChevronRight className="size-5" /></button>
    </div>
  );
}

export default function GuidePage({ collection = false }: { collection?: boolean }) {
  const { slug = '' } = useParams();
  const [sp] = useSearchParams();
  const draftId = collection ? '' : sp.get('draft') || '';
  const pub = usePublishedScene(!collection && !draftId ? slug : '');
  const draft = useScene(draftId);
  const col = usePublishedCollection(collection ? slug : '');
  const single = draftId ? draft.data : pub.data;
  const scenes = useMemo<Scene[]>(() => (collection ? col.data?.scenes ?? [] : single ? [single] : []), [collection, col.data, single]);
  const qLoading = collection ? col.isLoading : draftId ? draft.isLoading : pub.isLoading;
  const qError = collection ? col.error : draftId ? draft.error : pub.error;
  const [idx, setIdx] = useState(0);
  const scene: Scene | undefined = scenes[Math.min(idx, Math.max(0, scenes.length - 1))];
  const scenesRef = useRef(scenes);
  scenesRef.current = scenes;
  const idxRef = useRef(idx);
  idxRef.current = idx;

  const [lang, setLangState] = useState<LangKey>(() => detectLang(sp.get('lang')));
  const langs = useMemo<LangKey[]>(() => (scene ? sceneLangs(scene) : ['zh', 'en']), [scene]);
  useEffect(() => {
    if (!langs.includes(lang)) {
      const nav = (navigator.language || '').slice(0, 2) as LangKey;
      setLangState(langs.includes(nav) ? nav : langs.includes('en') && nav !== 'zh' ? 'en' : langs[0]);
    }
  }, [langs, lang]);
  const langRef = useRef(lang);
  langRef.current = lang;
  const t = useCallback((k: UiKey) => UI[lang][k] || UI.zh[k] || k, [lang]);
  const tRef = useRef(t);
  tRef.current = t;

  const [phase, setPhase] = useState<Phase>('cover');
  const [cam, setCam] = useState<CamState>({ kind: 'idle', key: 'idle' });
  const [camOn, setCamOn] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [found, setFound] = useState(false);
  const [coverHidden, setCoverHidden] = useState(false);
  const [coverLeaving, setCoverLeaving] = useState(false);
  const [jumpKey, setJumpKey] = useState(0);
  const [activeId, setActiveId] = useState('');
  const [card, setCard] = useState<CardState | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [widget, setWidget] = useState<WidgetState | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [pwIn, setPwIn] = useState('');
  const [pwErr, setPwErr] = useState(false);
  const [spaceOk, setSpaceOk] = useState(false);
  const [placed, setPlaced] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const spaceRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    isSpaceArSupported().then(setSpaceOk);
  }, []);
  const [bgmOn, setBgmOn] = useState(true);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const bgmOnRef = useRef(bgmOn);
  bgmOnRef.current = bgmOn;

  const videoRef = useRef<HTMLVideoElement>(null);
  const arRef = useRef<HTMLDivElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const tokRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const unlockedRef = useRef(false);
  const pendingRef = useRef<Spot | null>(null);
  const introDoneRef = useRef(false);
  const jumpedRef = useRef(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const cardRef = useRef(card);
  cardRef.current = card;
  const foundRef = useRef(found);
  foundRef.current = found;
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const toastTimer = useRef(0);

  const toast = useCallback((m: string, ms = 2600) => {
    setToastMsg(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(''), ms);
  }, []);
  const track = useCallback((type: AnalyticsEventType, spotId?: string) => {
    const s = sceneRef.current;
    if (s) api.track({ sceneId: s.id, type, lang: langRef.current, spotId }).catch(() => undefined);
  }, []);
  const narrator = useMemo(
    () => new Narrator(() => langRef.current, assetBase('audio/'), { onNoVoice: () => toast(tRef.current('noVoice')), onPlay: (it) => track('narration_play', it.id), onEnd: (it) => stageRef.current?.rts.forEach((r) => r.fire('narrEnd', { spot: it.id })) }),
    [toast, track],
  );
  const narr = useSyncExternalStore(narrator.subscribe, narrator.getSnapshot);

  const introSpot = (i = idxRef.current) => {
    const sc = scenesRef.current[i] || sceneRef.current;
    return sc ? findSpot(sc, sc.narration.intro) : undefined;
  };
  const introDone = useRef(new Set<number>());
  // ---------- 背景音乐 ----------
  const startBgm = (i = idxRef.current) => {
    const sc = scenesRef.current[i] || sceneRef.current;
    const a = sc ? sc.assets[sc.settings.bgm] : undefined;
    if (!a || !bgmOnRef.current) return stopBgm();
    if (bgmRef.current && bgmRef.current.dataset.src === a.src) {
      bgmRef.current.play().catch(() => undefined);
      return;
    }
    stopBgm();
    const el = new Audio(a.src);
    el.loop = true;
    el.volume = 0.35;
    el.dataset.src = a.src;
    bgmRef.current = el;
    el.play().catch(() => undefined);
  };
  const stopBgm = () => {
    bgmRef.current?.pause();
  };
  const playSound = (id: string) => {
    const sc = sceneRef.current;
    const a = sc ? sc.assets[id] : undefined;
    if (!a) return;
    const el = new Audio(a.src);
    el.play().catch(() => undefined);
  };
  const markActive = (id: string) => {
    setActiveId(id);
    stageRef.current?.rt.setActive(id);
  };
  const autoNarrate = (item: Spot | undefined, id = 'intro') => {
    if (!item) return;
    markActive(id);
    if (unlockedRef.current) narrator.play(item);
    else {
      narrator.show(item);
      pendingRef.current = item;
      toast(tRef.current('tapToHear'), 3200);
    }
  };

  // ---------- 相机 ----------
  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamOn(false);
  };
  const previewCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('nomedia');
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    streamRef.current = st;
    const v = videoRef.current;
    if (v) {
      v.srcObject = st;
      await v.play().catch(() => undefined);
    }
    setCamOn(true);
  };
  const cleanupStage = () => {
    stageRef.current?.dispose();
    stageRef.current = null;
  };

  // ---------- 卡片与点击 ----------
  const listDefs = scene ? scene.objects.filter((o) => o.list && isInteractive(o)) : [];
  const cardDefs = listDefs.filter((o) => o.click.action === 'card');
  const closeCard = (silent = false) => {
    setCard(null);
    if (!silent) {
      narrator.stop();
      markActive('');
    }
  };
  const openCard = (def: SceneObject, from?: TapPoint) => {
    setCard({ def, from, n: Date.now() });
    markActive(def.id);
    const s = sceneRef.current && findSpot(sceneRef.current, def.click.spot);
    if (s) narrator.play(s);
    track('card_open', def.click.spot || undefined);
  };
  const onAction = (def: SceneObject, at?: TapPoint, auto = false) => {
    const c = def.click;
    const mid = { x: window.innerWidth / 2, y: window.innerHeight * 0.45 };
    if (c.action === 'stop') {
      narrator.stop();
      markActive('');
      return;
    }
    if (c.action === 'quiz' || c.action === 'form' || c.action === 'countdown') {
      setCard(null);
      setWidget({ kind: c.action, w: c.widget, sceneId: sceneRef.current?.id || '', objId: def.id, n: Date.now() });
    }
    if (c.action === 'goto' && c.goto) {
      narrator.stop();
      window.location.href = absoluteUrl(`/guide/${c.goto}?mode=float&lang=${langRef.current}`);
      window.setTimeout(() => window.location.reload(), 50);
      return;
    }
    if (c.action === 'card') {
      if (auto && cardRef.current) return;
      return openCard(def, at || mid);
    }
    if (c.action === 'link' && c.url) {
      if (auto) toast('即将打开链接…', 1500);
      window.open(c.url, '_blank');
    }
    if (c.action === 'sound' && c.sound) playSound(c.sound);
    const s = sceneRef.current && findSpot(sceneRef.current, c.spot);
    if (s) {
      if (!auto) setCard(null);
      if (unlockedRef.current || !auto) narrator.play(s);
      else autoNarrate(s, def.id);
      markActive(def.id);
    }
    if (at && fxRef.current && ['show', 'hide', 'toggle'].includes(c.action)) burst(fxRef.current, at.x, at.y, 12);
  };
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const activate = (def: SceneObject, from?: TapPoint) => {
    if (stageRef.current) stageRef.current.rt.trigger(def, from);
    else onAction(def, from);
  };

  // ---------- AR 模式 ----------
  const jumpIn = () => {
    jumpedRef.current = true;
    try { navigator.vibrate?.(60); } catch { /* ignore */ }
    setJumpKey((k) => k + 1);
    setCoverLeaving(true);
    window.setTimeout(() => { if (jumpedRef.current) setCoverHidden(true); }, 600);
  };
  const onFoundRef = useRef((_i: number) => {});
  onFoundRef.current = (i: number) => {
    setFound(true);
    if (i !== idxRef.current) {
      idxRef.current = i;
      setIdx(i);
      setCard(null);
      narrator.stop();
    }
    if (!jumpedRef.current) {
      jumpIn();
      track('scan_success');
    }
    startBgm(i);
    if (!introDone.current.has(i)) {
      introDone.current.add(i);
      introDoneRef.current = true;
      window.setTimeout(() => { if (!cardRef.current && phaseRef.current === 'ar' && idxRef.current === i) autoNarrate(introSpot(i)); }, 1300);
    }
  };
  const startAR = async () => {
    const s = sceneRef.current;
    if (!s) return;
    const tok = ++tokRef.current;
    closeCard(true);
    cleanupStage();
    stopCamera();
    setPhase('ar');
    setFound(false);
    jumpedRef.current = false;
    setCoverHidden(false);
    setCoverLeaving(false);
    setCam({ kind: 'loading', key: 'camOpening', pct: 5 });
    if (s.settings.track === 'face' && !collection) {
      try {
        if (window.isSecureContext === false) throw new Error('https');
        const { startFaceStage } = await import('@/features/guide/face');
        const st = await startFaceStage(arRef.current!, {
          scene: s,
          getLang: () => langRef.current,
          onAction: (d, at, auto) => onActionRef.current(d, at, auto),
          canTap: () => !cardRef.current,
          onFound: () => onFoundRef.current(0),
          onLost: () => { setFound(false); stageRef.current?.rts.forEach((r) => r.fire('lost')); },
          onProgress: (p) => { if (tok === tokRef.current) setCam({ kind: 'loading', key: p < 20 ? 'camOpening' : 'faceModel', pct: p }); },
        });
        if (tok !== tokRef.current) return st.dispose();
        stageRef.current = st;
        setCam({ kind: 'ok', key: 'faceScan', pct: 100 });
      } catch (err) {
        if (tok !== tokRef.current) return;
        cleanupStage();
        setPhase('cover');
        const e = err as { name?: string; message?: string } | undefined;
        setCam({ kind: 'err', key: e?.message === 'https' ? 'https' : 'camFail2', suffix: ` 〔${(e && (e.name || e.message)) || ''}〕` });
      }
      return;
    }
    try {
      if (window.isSecureContext === false) throw new Error('https');
      await previewCamera();
      if (tok !== tokRef.current) return;
      setCam({ kind: 'loading', key: 'engine', pct: 15 });
      await loadArEngine();
      if (tok !== tokRef.current) return;
      setCam({ kind: 'loading', key: 'engine', pct: 35 });
      const prog = (p: number) => { if (tok === tokRef.current) setCam({ kind: 'loading', key: 'compiling', pct: 35 + p * 0.45, suffix: ` ${Math.round(p)}%` }); };
      const src = collection ? await resolveCollectionTarget(scenesRef.current, col.data?.mindUrl || '', prog) : await resolveTargetSrc(s, prog);
      if (tok !== tokRef.current) return;
      setCam({ kind: 'loading', key: 'camOpening', pct: 85 });
      stopCamera();
      const st = await startArStage(arRef.current!, src, {
        scenes: collection ? scenesRef.current : [s],
        getLang: () => langRef.current,
        onAction: (d, at, auto) => onActionRef.current(d, at, auto),
        canTap: () => foundRef.current && !cardRef.current,
        onFound: (i) => onFoundRef.current(i),
        onLost: () => { setFound(false); stageRef.current?.rts.forEach((r) => r.fire('lost')); },
      });
      if (tok !== tokRef.current) {
        st.dispose();
        return;
      }
      stageRef.current = st;
      setCam({ kind: 'ok', key: 'camReady', pct: 100 });
    } catch (err) {
      if (tok !== tokRef.current) return;
      cleanupStage();
      stopCamera();
      setPhase('cover');
      const e = err as { name?: string; message?: string } | undefined;
      const diag = ` 〔${location.protocol.replace(':', '')} · secure=${window.isSecureContext ? 'Y' : 'N'} · camera=${typeof navigator.mediaDevices?.getUserMedia === 'function' ? 'Y' : 'N'} · ${(e && (e.name || e.message)) || ''}〕`;
      setCam({ kind: 'err', key: e?.message === 'https' ? 'https' : 'camFail2', suffix: diag });
    }
  };

  // ---------- 悬浮模式 ----------
  const startFloat = async () => {
    const s = sceneRef.current;
    if (!s) return;
    const tok = ++tokRef.current;
    closeCard(true);
    cleanupStage();
    stopCamera();
    setPhase('float');
    setCoverHidden(true);
    jumpedRef.current = false;
    try {
      const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      if (typeof D.requestPermission === 'function') await D.requestPermission();
    } catch { /* ignore */ }
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    if (tok !== tokRef.current || !floatRef.current) return;
    stageRef.current = startFloatStage(floatRef.current, { scene: s, getLang: () => langRef.current, onAction: (d, at, auto) => onActionRef.current(d, at, auto), canTap: () => !cardRef.current, background: () => (videoRef.current && videoRef.current.srcObject ? videoRef.current : null) });
    startBgm();
    stageRef.current.rt.setActive(activeId);
    track('float_open');
    window.setTimeout(() => { if (phaseRef.current === 'float' && !cardRef.current) autoNarrate(introSpot()); }, 1300);
    try {
      await previewCamera();
      setFallback(false);
      if (tok !== tokRef.current) stopCamera();
    } catch {
      setFallback(true);
      toast(window.isSecureContext === false ? tRef.current('https') : tRef.current('camFail'));
    }
  };

  // ---------- 空间 AR ----------
  const startSpace = async () => {
    const s = sceneRef.current;
    if (!s || !spaceRef.current || !rootRef.current) return;
    const tok = ++tokRef.current;
    closeCard(true);
    cleanupStage();
    stopCamera();
    setPlaced(false);
    try {
      const st: SpaceStage = await startSpaceStage(spaceRef.current, rootRef.current, {
        scene: s,
        getLang: () => langRef.current,
        onAction: (d, at, auto) => onActionRef.current(d, at, auto),
        canTap: () => !cardRef.current,
        onPlaced: () => {
          setPlaced(true);
          try { navigator.vibrate?.(40); } catch { /* ignore */ }
          startBgm();
          track('scan_success');
          window.setTimeout(() => { if (phaseRef.current === 'space' && !cardRef.current) autoNarrate(introSpot()); }, 900);
        },
        onSearching: () => setPlaced(false),
        onEnd: () => { if (tok === tokRef.current) goHome(); },
      });
      if (tok !== tokRef.current) return st.dispose();
      stageRef.current = st;
      setPhase('space');
      setCoverHidden(true);
      track('space_open');
    } catch {
      if (tok !== tokRef.current) return;
      toast(tRef.current('xrFail'));
      startFloat();
    }
  };
  const spaceStage = () => (phaseRef.current === 'space' ? (stageRef.current as SpaceStage | null) : null);

  const goHome = () => {
    tokRef.current++;
    closeCard(true);
    narrator.stop();
    cleanupStage();
    stopCamera();
    setPhase('cover');
    setCoverHidden(false);
    setCoverLeaving(false);
    setFound(false);
    setFallback(false);
    setCam({ kind: 'idle', key: 'idle' });
    introDoneRef.current = false;
    introDone.current.clear();
    setPlaced(false);
    stopBgm();
    markActive('');
  };
  const takePhoto = async () => {
    const st = stageRef.current;
    if (!st) return;
    try {
      const c = await st.capture();
      setPhoto(c);
      track('photo');
      try { navigator.vibrate?.(30); } catch { /* ignore */ }
    } catch {
      toast('拍照失败，请重试');
    }
  };
  const switchFloatScene = () => {
    if (scenesRef.current.length < 2) return;
    const n = (idxRef.current + 1) % scenesRef.current.length;
    idxRef.current = n;
    setIdx(n);
    window.setTimeout(() => startFloat(), 0);
  };

  const setLang = (k: LangKey) => {
    if (k === langRef.current) return;
    langRef.current = k;
    setLangState(k);
    document.documentElement.lang = GUIDE_LANGS.find((l) => l.k === k)?.tts || k;
    stageRef.current?.rt.refreshLabels();
    if (phaseRef.current !== 'cover' && narrator.state.item) narrator.play(narrator.state.item);
    track('lang_change');
  };

  // ---------- 生命周期 ----------
  useEffect(() => {
    const unlock = () => {
      if (unlockedRef.current) return;
      unlockedRef.current = true;
      narrator.unlock();
      const p = pendingRef.current;
      if (p) {
        pendingRef.current = null;
        window.setTimeout(() => narrator.play(p), 120);
      }
    };
    document.addEventListener('click', unlock, true);
    document.addEventListener('touchend', unlock, true);
    const vis = () => { if (document.hidden) { narrator.stop(); stopBgm(); stageRef.current?.rts.forEach((r) => r.pauseMedia()); } };
    document.addEventListener('visibilitychange', vis);
    return () => {
      document.removeEventListener('click', unlock, true);
      document.removeEventListener('touchend', unlock, true);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [narrator]);
  useEffect(() => () => {
    tokRef.current++;
    stageRef.current?.dispose();
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    narrator.stop();
    bgmRef.current?.pause();
  }, [narrator]);
  const booted = useRef(false);
  useEffect(() => {
    if (!scene || booted.current) return;
    booted.current = true;
    track('open');
    if (sp.get('mode') === 'float') startFloat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  // ---------- 渲染 ----------
  if (qLoading || (!scene && !qError)) {
    return <div className="g-fallback fixed inset-0 grid place-items-center"><Loader2 className="relative size-6 animate-spin text-primary" /></div>;
  }
  if (qError || !scene) {
    return (
      <div className="g-fallback fixed inset-0 grid place-items-center p-6 text-center">
        <div className="relative rounded-3xl bg-white p-6 shadow-soft">
          <div className="font-semibold">导览暂时打不开</div>
          <p className="mt-2 text-sm text-muted-foreground">{qError instanceof Error ? qError.message : '请稍后再试'}</p>
        </div>
      </div>
    );
  }

  const gate = draftId ? 'open' : accessState(scene.settings.access, unlocked || sessionStorage.getItem('unlock:' + scene.id) === '1');
  if (gate !== 'open') {
    const A = scene.settings.access;
    const fmt = (t: string) => new Date(t).toLocaleString('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    return (
      <div className="g-fallback fixed inset-0 grid place-items-center p-6 text-center">
        <div className="relative w-full max-w-xs rounded-3xl bg-white p-6 shadow-soft">
          <div className="text-lg font-bold">{scene.settings.name}</div>
          {gate === 'password' ? (
            <form
              className="mt-4 space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = (await hashPassword(pwIn.trim())) === A.pwHash;
                setPwErr(!ok);
                if (ok) {
                  sessionStorage.setItem('unlock:' + scene.id, '1');
                  setUnlocked(true);
                }
              }}
            >
              <p className="text-sm text-muted-foreground">这个体验需要访问密码</p>
              <input autoFocus value={pwIn} onChange={(e) => { setPwIn(e.target.value); setPwErr(false); }} placeholder="请输入密码" className="h-12 w-full rounded-2xl border border-input px-4 text-center text-base outline-none focus:border-primary" />
              {pwErr ? <p className="text-xs text-red-600">密码不对，再试一次</p> : null}
              <button className="h-11 w-full rounded-full bg-primary text-sm font-semibold text-white">进入</button>
            </form>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">{gate === 'notStarted' ? `活动将于 ${fmt(A.start)} 开始，敬请期待` : A.endText || '活动已结束，感谢参与'}</p>
          )}
        </div>
      </div>
    );
  }
  const ta = scene.assets[scene.target.asset];
  const LP = scene.settings.landing;
  const theme = LP.enabled ? LP.theme : '';
  const coverTitle = collection ? col.data?.name || scene.settings.name : LP.enabled && LP.title ? LP.title : scene.settings.name;
  const coverSub = LP.enabled && LP.subtitle ? LP.subtitle : t('sub');
  const startText = LP.enabled && LP.button ? LP.button : scene.settings.track === 'face' && !collection ? t('faceStart').replace(/^🤳\s*/u, '') : t('start').replace(/^📷\s*/u, '');
  const bgAsset = LP.enabled ? scene.assets[LP.bg] : undefined;
  const hasBgm = !!scene.assets[scene.settings.bgm];
  const chrome = phase === 'float' || phase === 'space' || (phase === 'ar' && coverHidden);
  const intro = findSpot(scene, scene.narration.intro);
  const rtl = lang === 'ar';
  const pills: { id: string; icon: string; text: string; run: (from: TapPoint) => void }[] = [];
  if (intro) pills.push({ id: 'intro', icon: intro.icon, text: intro.name[lang] || intro.name.zh || '', run: () => { closeCard(true); narrator.play(intro); markActive('intro'); } });
  listDefs.forEach((d) => {
    const L = objectLabel(scene, d, lang);
    pills.push({ id: d.id, icon: L.icon, text: L.text, run: (from) => activate(d, from) });
  });
  const stepCard = (dir: number) => {
    if (!cardDefs.length) return;
    const i = card ? cardDefs.findIndex((d) => d.id === card.def.id) : -1;
    openCard(cardDefs[(Math.max(0, i) + dir + cardDefs.length) % cardDefs.length], { x: dir > 0 ? window.innerWidth - 30 : 30, y: window.innerHeight * 0.4 });
  };
  const isFace = scene.settings.track === 'face' && !collection;
  const scanTip = isFace && phase === 'ar' ? (found ? t('faceFound') : t('faceLost')) : phase === 'space' ? (placed ? t('placed') : t('placeHint')) : phase === 'float' ? t('drag') : found ? t('found') : t('lost');
  const canSpace = spaceOk && scene.settings.space && !isFace;

  return (
    <div ref={rootRef} className={cn('fixed inset-0 overflow-hidden select-none', phase === 'space' ? 'bg-transparent' : 'bg-ink')} style={{ WebkitTapHighlightColor: 'transparent' }}>
      <div ref={spaceRef} className="pointer-events-none absolute inset-0 hidden" />
      <video ref={videoRef} playsInline muted autoPlay className={cn('absolute inset-0 h-full w-full object-cover', !camOn && 'hidden')} />
      {(phase === 'float' && (fallback || !camOn)) ? <div className="g-fallback absolute inset-0" /> : null}
      <div ref={arRef} className={cn('absolute inset-0 overflow-hidden', phase !== 'ar' && 'hidden')} />
      <div ref={floatRef} className={cn('absolute inset-0 touch-none', phase !== 'float' && 'hidden')} />
      {phase === 'float' ? (
        <div className="g-sparkles pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 16 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, width: 4 + (i % 4) * 2, height: 4 + (i % 4) * 2, animationDuration: `${6 + (i % 7)}s`, animationDelay: `${-i * 0.7}s` }} />
          ))}
        </div>
      ) : null}

      {chrome ? (
        <>
          <header className="absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-3 pt-[calc(10px+env(safe-area-inset-top))] pb-2">
            <button aria-label="返回" onClick={goHome} className="glass grid size-10 place-items-center rounded-full shadow-soft"><ChevronLeft className="size-5" /></button>
            <div className="glass flex min-w-0 flex-1 items-center gap-2 rounded-full px-4 py-2 shadow-soft">
              <ScanLine className="size-4 shrink-0 text-primary" />
              <span className="truncate text-sm font-semibold">{scene.settings.name}</span>
              <span className="truncate text-[11px] text-muted-foreground">· {scanTip}</span>
            </div>
            {hasBgm ? (
              <button aria-label={bgmOn ? '关闭音乐' : '打开音乐'} onClick={() => { const v = !bgmOn; setBgmOn(v); bgmOnRef.current = v; if (v) startBgm(); else stopBgm(); }} className="glass grid size-10 place-items-center rounded-full shadow-soft">
                {bgmOn ? <Music className="size-4 text-primary" /> : <VolumeX className="size-4" />}
              </button>
            ) : null}
            {phase === 'float' && scenes.length > 1 ? (
              <button aria-label="切换作品" onClick={switchFloatScene} className="glass grid size-10 place-items-center rounded-full shadow-soft"><Layers className="size-4 text-primary" /></button>
            ) : null}
            {phase === 'space' ? (
              <button onClick={() => { closeCard(true); startFloat(); }} className="glass flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-primary shadow-soft">
                <Sparkles className="size-4" />{t('toFloat')}
              </button>
            ) : (
              <button onClick={() => { closeCard(true); if (phase === 'ar') startFloat(); else startAR(); }} className="glass flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-primary shadow-soft">
                {phase === 'ar' ? <Sparkles className="size-4" /> : <Camera className="size-4" />}
                {phase === 'ar' ? t('toFloat') : t('toAR')}
              </button>
            )}
            {phase === 'float' && canSpace ? (
              <button aria-label={t('toSpace')} onClick={() => { closeCard(true); startSpace(); }} className="glass grid size-10 place-items-center rounded-full shadow-soft"><Compass className="size-4 text-primary" /></button>
            ) : null}
          </header>

          <nav className={cn('scrollbar-none absolute top-[calc(68px+env(safe-area-inset-top))] right-2 bottom-[calc(30vh+24px)] z-20 flex flex-col justify-center gap-2 overflow-y-auto', card && 'invisible')}>
            {pills.map((p, i) => (
              <button
                key={p.id}
                onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); p.run({ x: r.left + 16, y: r.top + r.height / 2 }); }}
                className={cn('g-pill flex items-center gap-2 self-end rounded-full py-1.5 pr-3.5 pl-1.5 text-[12.5px] font-semibold shadow-soft transition', activeId === p.id ? 'bg-primary text-white shadow-float' : 'glass text-slate-700')}
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <span className={cn('grid size-7 place-items-center rounded-full text-sm', activeId === p.id ? 'bg-white/25' : 'bg-white')}>{p.icon}</span>
                <span className="max-w-[9.5rem] truncate">{p.text}</span>
              </button>
            ))}
          </nav>

          {phase === 'space' && !placed ? (
            <div className="pointer-events-none absolute inset-x-0 top-[38%] z-20 flex flex-col items-center gap-3">
              <div className="g-scan-ring size-24 rounded-full border-4 border-white/80" />
              <p className="max-w-[80vw] rounded-2xl bg-ink/75 px-4 py-2 text-center text-[13px] text-white">{t('placeHint')}</p>
            </div>
          ) : null}
          {phase === 'space' && placed ? (
            <div data-xr-ui className="absolute right-3 bottom-[calc(30vh+24px)] z-30 flex flex-col gap-2">
              <button aria-label={t('bigger')} onClick={(e) => { e.stopPropagation(); spaceStage()?.zoom(1.25); }} className="glass grid size-11 place-items-center rounded-full shadow-soft"><Plus className="size-5" /></button>
              <button aria-label={t('smaller')} onClick={(e) => { e.stopPropagation(); spaceStage()?.zoom(0.8); }} className="glass grid size-11 place-items-center rounded-full shadow-soft"><Minus className="size-5" /></button>
              <button aria-label={t('replace')} onClick={(e) => { e.stopPropagation(); closeCard(true); narrator.stop(); spaceStage()?.replace(); }} className="glass grid size-11 place-items-center rounded-full shadow-soft"><RotateCcw className="size-5" /></button>
            </div>
          ) : null}
          {scene.settings.photo && !card && phase !== 'space' ? (
            <button
              aria-label="拍照"
              onClick={(e) => { e.stopPropagation(); takePhoto(); }}
              className="absolute bottom-[calc(30vh+24px)] left-3 z-30 grid size-14 place-items-center rounded-full border-4 border-white bg-white/30 text-white shadow-float backdrop-blur"
              style={theme ? { background: theme } : undefined}
            >
              <Aperture className="size-6" />
            </button>
          ) : null}
          <section className="glass absolute inset-x-2.5 bottom-[calc(10px+env(safe-area-inset-bottom))] z-[35] flex max-h-[30vh] flex-col gap-2 rounded-[26px] p-3 shadow-soft ring-1 ring-white">
            <div className="flex items-center gap-3">
              <button
                aria-label="播放"
                onClick={(e) => { e.stopPropagation(); narrator.toggle(); }}
                className={cn('relative grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white shadow-float', narr.playing && 'g-play-ring')}
              >
                {narr.playing ? <Pause className="size-5" /> : <Play className="size-5" />}
              </button>
              <div className="min-w-0 flex-1" dir={rtl ? 'rtl' : 'ltr'}>
                <div className="truncate text-[15px] font-bold">{narr.item ? `${narr.item.icon} ${narr.item.name[lang] || narr.item.name.zh || ''}` : scene.settings.name}</div>
                <div className="text-[11px] text-muted-foreground">{narr.playing ? t('playing') : t('paused')}</div>
              </div>
            </div>
            <LangPills lang={lang} langs={langs} onChange={setLang} />
            <div className="h-1 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-primary transition-[width] duration-200" style={{ width: `${Math.round(narr.progress * 100)}%` }} /></div>
            <p className="scrollbar-thin overflow-y-auto text-[14px] leading-relaxed text-slate-700 select-text" dir={rtl ? 'rtl' : 'ltr'}>
              {narr.item ? narr.item.text[lang] || narr.item.text.zh : ''}
            </p>
          </section>
        </>
      ) : null}

      {card ? <CardOverlay scene={scene} card={card} lang={lang} fx={fxRef.current} onClose={() => closeCard()} onStep={stepCard} /> : null}
      <div ref={fxRef} className="pointer-events-none absolute inset-0 z-[45] overflow-hidden" />

      {!coverHidden ? (
        <section
          className={cn(
            'absolute inset-0 z-40 flex flex-col justify-between px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(20px+env(safe-area-inset-bottom))]',
            phase === 'cover' ? (bgAsset ? 'g-idle text-white' : 'g-idle g-fallback text-foreground') : 'bg-[radial-gradient(115%_75%_at_50%_46%,transparent_48%,rgba(11,18,32,.7)_100%)] text-white',
            coverLeaving && 'g-cover-leave',
          )}
          style={phase === 'cover' && bgAsset ? { backgroundImage: `linear-gradient(rgba(11,18,32,.35),rgba(11,18,32,.65)), url("${bgAsset.src}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
        >
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[26px] font-bold tracking-wide">{coverTitle}</div>
              <div className={cn('text-xs', phase === 'cover' && !bgAsset ? 'text-muted-foreground' : 'text-white/85')}>{coverSub}</div>
              {collection && scenes.length > 1 ? <div className={cn('mt-1 text-[11px]', phase === 'cover' && !bgAsset ? 'text-muted-foreground' : 'text-white/80')}>合集 · 共 {scenes.length} 张海报，扫哪张就看哪张</div> : null}
            </div>
            <LangPills lang={lang} langs={langs} onChange={setLang} className="w-full max-w-[22rem]" />
          </div>
          <div className="pointer-events-none relative flex flex-col items-center gap-4">
            <div className="g-scan">
              <i /><i /><i /><i />
              {ta ? <img src={ta.src} alt="" className={cn('absolute inset-[8%] h-[84%] w-[84%] rounded-2xl object-cover', phase === 'cover' ? 'opacity-95 shadow-float' : 'opacity-15')} /> : null}
              {phase !== 'cover' ? <div className="g-scan-line" /> : null}
            </div>
            <p className={cn('max-w-[88vw] rounded-full px-4 py-2 text-center text-sm font-semibold', phase === 'cover' ? 'bg-white text-slate-700 shadow-soft' : 'bg-ink/70 text-white')}>
              {isFace ? (phase === 'cover' ? t('faceTip') : t('faceScan')) : phase === 'cover' ? t('tip') : t('scan')}
            </p>
          </div>
          <div className="relative flex flex-col items-center gap-3">
            {cam.kind !== 'idle' ? (
              <div className={cn('flex max-w-[90vw] items-center gap-2 rounded-2xl px-3 py-1.5 text-center text-[12.5px] leading-snug', phase === 'cover' ? 'bg-white/80 text-red-600' : 'bg-black/35')}>
                <span className={cn('size-2 shrink-0 rounded-full', cam.kind === 'ok' ? 'bg-emerald-400' : cam.kind === 'err' ? 'bg-red-500' : 'animate-pulse bg-brand-400')} />
                {t(cam.key)}{cam.suffix || ''}
              </div>
            ) : null}
            {cam.kind === 'loading' ? (
              <div className="h-1 w-[62vw] max-w-[260px] overflow-hidden rounded-full bg-white/25"><div className="h-full bg-brand-400 transition-[width]" style={{ width: `${cam.pct || 0}%` }} /></div>
            ) : null}
            {phase === 'cover' ? (
              <button onClick={startAR} style={theme ? { background: theme } : undefined} className="flex h-14 w-full max-w-[22rem] items-center justify-center gap-2 rounded-full bg-primary text-[17px] font-bold text-white shadow-float active:scale-[.98]">
                <Camera className="size-5" />
                {startText}
              </button>
            ) : null}
            {phase === 'cover' && canSpace ? (
              <button onClick={startSpace} className={cn('flex h-11 w-full max-w-[22rem] items-center justify-center gap-1.5 rounded-full text-sm font-semibold', bgAsset ? 'bg-white/90 text-primary' : 'bg-white text-primary shadow-soft ring-1 ring-brand-100')}>
                <Compass className="size-4" />{t('space').replace(/^🧭\s*/u, '')}
              </button>
            ) : null}
            <button onClick={startFloat} className={cn('h-11 w-full max-w-[22rem] rounded-full text-sm font-semibold', phase === 'cover' ? 'bg-white text-primary shadow-soft ring-1 ring-brand-100' : 'bg-white/15 text-white ring-1 ring-white/30')}>
              {t('float')}
            </button>
          </div>
        </section>
      ) : null}

      {jumpKey > 0 ? (
        <div key={jumpKey} className="pointer-events-none absolute inset-0 z-[58] flex items-center justify-center">
          <div className="g-flash" />
          <div className="g-badge relative rounded-full bg-primary px-6 py-3 text-[17px] font-bold text-white shadow-float">✨ {t('foundJump')}</div>
        </div>
      ) : null}
      <div className={cn('pointer-events-none absolute top-[calc(72px+env(safe-area-inset-top))] left-1/2 z-[70] max-w-[86vw] -translate-x-1/2 rounded-2xl bg-ink/90 px-4 py-2 text-center text-[13px] text-white transition', toastMsg ? 'opacity-100' : '-translate-y-2 opacity-0')}>{toastMsg}</div>
      {widget ? <WidgetOverlay st={widget} onClose={() => setWidget(null)} onCountdownEnd={() => stageRef.current?.rts.forEach((r) => r.fireAnimEnd(widget.objId))} /> : null}
      {photo ? <SharePoster photo={photo} title={coverTitle} theme={theme || '#1f6bff'} url={window.location.href.replace(/[?&](mode|draft|lang)=[^&#]*/g, '')} onClose={() => setPhoto(null)} /> : null}
      {draftId ? <div className="pointer-events-none absolute bottom-[calc(30vh+30px)] left-1/2 z-[60] -translate-x-1/2 rounded-full bg-amber-500 px-3 py-1 text-xs text-white">草稿预览</div> : null}
    </div>
  );
}
