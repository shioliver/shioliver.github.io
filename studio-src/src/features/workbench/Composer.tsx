/* 创作输入框（工作台的主体）：一句话需求 + 「+」上传图片 + 选择模型 → Agent 生成 AR 作品 */
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowUp, Check, ChevronDown, Loader2, Plus, X } from 'lucide-react';
import { LANG_KEYS } from '@/types/scene';
import { cn, errMsg } from '@/lib/utils';
import { qk } from '@/hooks/api';
import { prepareAgentImage, type AgentImage } from '@/features/agent/images';
import { generateWork, STEP_LABELS, STEP_ORDER, type Progress } from '@/features/agent/generate';
import { useModelConfig, useModelStore, type ProviderId } from '@/features/agent/modelStore';

const MODELS: { id: ProviderId; label: string }[] = [
  { id: 'openai', label: 'GPT' },
  { id: 'deepseek', label: 'DeepSeek' },
];

export function Composer() {
  const cfg = useModelConfig();
  const setProvider = useModelStore((s) => s.setProvider);
  const nav = useNavigate();
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState('');
  const [images, setImages] = useState<AgentImage[]>([]);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const cur = MODELS.find((m) => m.id === cfg.provider) || { id: cfg.provider, label: '自定义' };

  async function addFiles(list: FileList | File[] | null) {
    const files = Array.from(list || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    setReading(true);
    setError('');
    const out: AgentImage[] = [];
    for (const f of files.slice(0, Math.max(0, 12 - images.length))) {
      try {
        out.push(await prepareAgentImage(f));
      } catch {
        setError(`「${f.name}」无法读取`);
      }
    }
    setImages((p) => [...p, ...out].slice(0, 12));
    setReading(false);
  }
  async function run() {
    if (busy) return;
    if (!cfg.apiKey) return setError(`还没有填写 ${cur.label} 的 API Key，请到「设置」里填写`);
    if (!images.length) return setError('请点左下角的 + 上传图片，第一张一般是要扫描的海报');
    setBusy(true);
    setError('');
    try {
      const { scene, notes } = await generateWork(cfg, { prompt, images, langs: [...LANG_KEYS] }, setProgress);
      try {
        sessionStorage.setItem(`agent-notes:${scene.id}`, JSON.stringify(notes));
      } catch {
        /* ignore */
      }
      qc.invalidateQueries({ queryKey: qk.scenes });
      toast.success(`已生成「${scene.settings.name}」`);
      nav(`/editor/${scene.id}`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }
  const stepIdx = progress ? STEP_ORDER.indexOf(progress.step) : -1;

  return (
    <div className="w-full">
      <div
        className={cn(
          'rounded-[28px] bg-white p-3 shadow-[0_12px_40px_-12px_rgba(15,23,42,.18)] ring-1 transition',
          over ? 'ring-2 ring-primary' : 'ring-border focus-within:ring-primary/60',
        )}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
      >
        {images.length ? (
          <div className="flex flex-wrap gap-2 px-2 pt-1 pb-2">
            {images.map((im, i) => (
              <div key={i} className="group relative size-16 overflow-hidden rounded-xl bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:10px_10px] ring-1 ring-border" title={im.name}>
                <img src={im.dataUrl} alt={im.name} className="h-full w-full object-cover" />
                {i === 0 ? <span className="absolute inset-x-0 bottom-0 bg-primary/90 text-center text-[10px] text-white">识别图</span> : null}
                <button aria-label="移除图片" disabled={busy} onClick={() => setImages((p) => p.filter((_, j) => j !== i))} className="absolute top-0.5 right-0.5 grid size-5 place-items-center rounded-full bg-slate-900/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <textarea
          aria-label="描述你想要的 AR 作品"
          rows={3}
          value={prompt}
          disabled={busy}
          onChange={(e) => setPrompt(e.target.value)}
          onPaste={(e) => { const fs = Array.from(e.clipboardData.files || []); if (fs.length) { e.preventDefault(); addFiles(fs); } }}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } }}
          placeholder="描述你想要的 AR 作品，例如：图一是海报，扫描后地图浮起来，点击地标弹出卡片并讲解"
          className="block w-full resize-none bg-transparent px-3 py-2 text-[15.5px] leading-relaxed outline-none placeholder:text-slate-400"
        />
        <div className="flex items-center gap-2 px-1 pt-1">
          <button
            aria-label="上传图片"
            title="上传图片（也可以拖进来或粘贴）"
            onClick={() => fileRef.current?.click()}
            disabled={busy || reading || images.length >= 12}
            className="grid size-10 place-items-center rounded-full text-slate-500 ring-1 ring-border transition hover:bg-muted hover:text-primary disabled:opacity-40"
          >
            {reading ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-5" />}
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          <div className="relative">
            <button
              aria-haspopup="listbox"
              aria-expanded={menu}
              onClick={() => setMenu((v) => !v)}
              disabled={busy}
              className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-slate-600 ring-1 ring-border transition hover:bg-muted"
            >
              <span className={cn('size-2 rounded-full', cfg.apiKey ? 'bg-emerald-500' : 'bg-amber-400')} />
              {cur.label}
              <ChevronDown className="size-4 text-slate-400" />
            </button>
            {menu ? (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div role="listbox" className="absolute bottom-12 left-0 z-20 w-44 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-border">
                  {MODELS.map((m) => (
                    <button
                      key={m.id}
                      role="option"
                      aria-selected={cfg.provider === m.id}
                      onClick={() => { setProvider(m.id); setMenu(false); setError(''); }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted"
                    >
                      <span className="flex-1">{m.label}</span>
                      {cfg.provider === m.id ? <Check className="size-4 text-primary" /> : null}
                    </button>
                  ))}
                  <button onClick={() => { setMenu(false); nav('/settings'); }} className="mt-1 w-full rounded-xl border-t px-3 py-2 text-left text-xs text-muted-foreground hover:bg-muted">设置 Key 和接口…</button>
                </div>
              </>
            ) : null}
          </div>
          <button
            aria-label="生成"
            onClick={run}
            disabled={busy || reading}
            className={cn('ml-auto grid size-10 place-items-center rounded-full text-white transition', prompt.trim() || images.length ? 'bg-primary shadow-float hover:brightness-110' : 'bg-slate-300')}
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowUp className="size-5" />}
          </button>
        </div>
      </div>

      {progress ? (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2" aria-live="polite">
          {STEP_ORDER.map((s, i) => (
            <span key={s} className={cn('flex items-center gap-1 rounded-full px-3 py-1 text-xs', i === stepIdx ? 'bg-accent font-semibold text-accent-foreground' : i < stepIdx ? 'text-emerald-600' : 'bg-muted text-muted-foreground')}>
              {i < stepIdx ? <Check className="size-3.5" /> : i === stepIdx ? <Loader2 className="size-3.5 animate-spin" /> : null}
              {STEP_LABELS[s]}
            </span>
          ))}
          <span className="w-full text-center text-xs text-muted-foreground">{progress.detail}</span>
        </div>
      ) : null}
      {error ? <div role="alert" className="mt-3 rounded-2xl bg-red-50 px-4 py-2.5 text-center text-sm text-red-600">{error}</div> : null}
    </div>
  );
}
