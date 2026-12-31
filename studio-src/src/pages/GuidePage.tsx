/* =====================================================================
   手机导览页（游客扫码打开）
   封面 → 点按钮打开相机 → 对准海报 → 识别成功自动进入导览
   内容全部来自已发布的场景（GET /public/scenes/{slug}）
   ===================================================================== */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Camera, ChevronLeft, ChevronRight, Loader2, Pause, Play, ScanLine, Sparkles, X } from 'lucide-react';
import { usePublishedScene, useScene } from '@/hooks/api';
import { api } from '@/api';
import { assetBase } from '@/config/env';
import { cn } from '@/lib/utils';
import { findSpot, isInteractive, objectLabel, type TapPoint } from '@/features/scene/runtime';
import type { LangKey, Scene, SceneObject, Spot } from '@/types/scene';
import type { AnalyticsEventType } from '@/types/api';
import { GUIDE_LANGS, UI, detectLang, type UiKey } from '@/features/guide/i18n';
import { Narrator } from '@/features/guide/narrator';
import { loadArEngine, startArStage, startFloatStage, type Stage } from '@/features/guide/stages';
import { resolveTargetSrc } from '@/features/guide/target';
import { beam, burst } from '@/features/guide/fx';
import '@/features/guide/guide.css';

type Phase = 'cover' | 'ar' | 'float';
interface CamState { kind: 'idle' | 'loading' | 'ok' | 'err'; key: UiKey; pct?: number; suffix?: string }
interface CardState { def: SceneObject; from?: TapPoint; n: number }

function LangPills({ lang, onChange, className }: { lang: LangKey; onChange: (k: LangKey) => void; className?: string }) {
  return (
    <div className={cn('flex gap-1', className)}>
      {GUIDE_LANGS.map((l) => (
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

export default function GuidePage() {
  const { slug = '' } = useParams();
  const [sp] = useSearchParams();
  const draftId = sp.get('draft') || '';
  const pub = usePublishedScene(draftId ? '' : slug);
  const draft = useScene(draftId);
  const q = draftId ? draft : pub;
  const scene = q.data;

  const [lang, setLangState] = useState<LangKey>(() => detectLang(sp.get('lang')));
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
    () => new Narrator(() => langRef.current, assetBase('audio/'), { onNoVoice: () => toast(tRef.current('noVoice')), onPlay: (it) => track('narration_play', it.id) }),
    [toast, track],
  );
  const narr = useSyncExternalStore(narrator.subscribe, narrator.getSnapshot);

  const introSpot = () => (sceneRef.current ? findSpot(sceneRef.current, sceneRef.current.narration.intro) : undefined);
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
  const onAction = (def: SceneObject, at?: TapPoint) => {
    const c = def.click;
    if (c.action === 'card') return openCard(def, at);
    if (c.action === 'link' && c.url) window.open(c.url, '_blank');
    const s = sceneRef.current && findSpot(sceneRef.current, c.spot);
    if (s) {
      setCard(null);
      narrator.play(s);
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
  const onFoundRef = useRef(() => {});
  onFoundRef.current = () => {
    setFound(true);
    if (!jumpedRef.current) {
      jumpIn();
      track('scan_success');
    }
    if (!introDoneRef.current) {
      introDoneRef.current = true;
      window.setTimeout(() => { if (!cardRef.current && phaseRef.current === 'ar') autoNarrate(introSpot()); }, 1300);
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
    try {
      if (window.isSecureContext === false) throw new Error('https');
      await previewCamera();
      if (tok !== tokRef.current) return;
      setCam({ kind: 'loading', key: 'engine', pct: 15 });
      await loadArEngine();
      if (tok !== tokRef.current) return;
      setCam({ kind: 'loading', key: 'engine', pct: 35 });
      const src = await resolveTargetSrc(s, (p) => { if (tok === tokRef.current) setCam({ kind: 'loading', key: 'compiling', pct: 35 + p * 0.45, suffix: ` ${Math.round(p)}%` }); });
      if (tok !== tokRef.current) return;
      setCam({ kind: 'loading', key: 'camOpening', pct: 85 });
      stopCamera();
      const st = await startArStage(arRef.current!, src, {
        scene: s,
        getLang: () => langRef.current,
        onAction: (d, at) => onActionRef.current(d, at),
        canTap: () => foundRef.current && !cardRef.current,
        onFound: () => onFoundRef.current(),
        onLost: () => setFound(false),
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
    stageRef.current = startFloatStage(floatRef.current, { scene: s, getLang: () => langRef.current, onAction: (d, at) => onActionRef.current(d, at), canTap: () => !cardRef.current });
    stageRef.current.rt.setActive(activeId);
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
    markActive('');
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
    const vis = () => { if (document.hidden) narrator.stop(); };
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
  if (q.isLoading || (!scene && !q.isError)) {
    return <div className="g-fallback fixed inset-0 grid place-items-center"><Loader2 className="relative size-6 animate-spin text-primary" /></div>;
  }
  if (q.isError || !scene) {
    return (
      <div className="g-fallback fixed inset-0 grid place-items-center p-6 text-center">
        <div className="relative rounded-3xl bg-white p-6 shadow-soft">
          <div className="font-semibold">导览暂时打不开</div>
          <p className="mt-2 text-sm text-muted-foreground">{q.error instanceof Error ? q.error.message : '请稍后再试'}</p>
        </div>
      </div>
    );
  }

  const ta = scene.assets[scene.target.asset];
  const chrome = phase === 'float' || (phase === 'ar' && coverHidden);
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
  const scanTip = phase === 'float' ? t('drag') : found ? t('found') : t('lost');

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink select-none" style={{ WebkitTapHighlightColor: 'transparent' }}>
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
            <button onClick={() => { closeCard(true); if (phase === 'ar') startFloat(); else startAR(); }} className="glass flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-primary shadow-soft">
              {phase === 'ar' ? <Sparkles className="size-4" /> : <Camera className="size-4" />}
              {phase === 'ar' ? t('toFloat') : t('toAR')}
            </button>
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
            <LangPills lang={lang} onChange={setLang} />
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
            phase === 'cover' ? 'g-idle g-fallback text-foreground' : 'bg-[radial-gradient(115%_75%_at_50%_46%,transparent_48%,rgba(11,18,32,.7)_100%)] text-white',
            coverLeaving && 'g-cover-leave',
          )}
        >
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[26px] font-bold tracking-wide">{scene.settings.name}</div>
              <div className={cn('text-xs', phase === 'cover' ? 'text-muted-foreground' : 'text-white/80')}>{t('sub')}</div>
            </div>
            <LangPills lang={lang} onChange={setLang} className="w-full max-w-[22rem]" />
          </div>
          <div className="pointer-events-none relative flex flex-col items-center gap-4">
            <div className="g-scan">
              <i /><i /><i /><i />
              {ta ? <img src={ta.src} alt="" className={cn('absolute inset-[8%] h-[84%] w-[84%] rounded-2xl object-cover', phase === 'cover' ? 'opacity-95 shadow-float' : 'opacity-15')} /> : null}
              {phase !== 'cover' ? <div className="g-scan-line" /> : null}
            </div>
            <p className={cn('max-w-[88vw] rounded-full px-4 py-2 text-center text-sm font-semibold', phase === 'cover' ? 'bg-white text-slate-700 shadow-soft' : 'bg-ink/70 text-white')}>
              {phase === 'cover' ? t('tip') : t('scan')}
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
              <button onClick={startAR} className="flex h-14 w-full max-w-[22rem] items-center justify-center gap-2 rounded-full bg-primary text-[17px] font-bold text-white shadow-float active:scale-[.98]">
                <Camera className="size-5" />
                {t('start').replace(/^📷\s*/u, '')}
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
      {draftId ? <div className="pointer-events-none absolute bottom-[calc(30vh+30px)] left-1/2 z-[60] -translate-x-1/2 rounded-full bg-amber-500 px-3 py-1 text-xs text-white">草稿预览</div> : null}
    </div>
  );
}
