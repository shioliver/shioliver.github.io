/* 创作输入框：上传图片 + 一句话描述 → Agent 生成 AR 作品 */
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, ImagePlus, KeyRound, Loader2, Sparkles, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { LANG_KEYS, type LangKey } from '@/types/scene';
import { LANG_NAMES } from '@/features/scene/constants';
import { cn, errMsg } from '@/lib/utils';
import { qk } from '@/hooks/api';
import { prepareAgentImage, type AgentImage } from '@/features/agent/images';
import { generateWork, STEP_LABELS, STEP_ORDER, type Progress } from '@/features/agent/generate';
import { PRESETS, useModelConfig } from '@/features/agent/modelStore';

const EXAMPLES = [
  '图一是海报底图，其他几张是点击地标后弹出的卡片，配中文和英文讲解',
  '校园导览：扫描校园平面图，每栋楼弹出介绍卡片',
  '产品海报扫码后，产品图立在海报上，点击弹出参数卡片',
];

export function Composer() {
  const cfg = useModelConfig();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState('');
  const [images, setImages] = useState<AgentImage[]>([]);
  const [langs, setLangs] = useState<LangKey[]>(['zh', 'en']);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const noKey = !cfg.apiKey;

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
    if (!images.length) return setError('请先上传图片，第一张一般是要扫描的海报');
    setBusy(true);
    setError('');
    try {
      const { scene, notes } = await generateWork(cfg, { prompt, images, langs }, setProgress);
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
    <Card className="p-5">
      <label htmlFor="ar-prompt" className="text-sm font-semibold">描述你想要的 AR 效果</label>
      <Textarea
        id="ar-prompt"
        rows={3}
        className="mt-2 text-[15px]"
        value={prompt}
        disabled={busy}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="例如：图一是海报底图，扫描后地图浮起来；其他图片是点击地标后弹出的卡片，配中文和英文讲解"
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {EXAMPLES.map((x) => (
          <button key={x} disabled={busy} onClick={() => setPrompt(x)} className="rounded-full bg-muted px-3 py-1 text-xs text-slate-600 hover:bg-accent hover:text-accent-foreground">
            {x}
          </button>
        ))}
      </div>

      <div className="mt-4 text-sm font-semibold">图片素材 <span className="font-normal text-muted-foreground">（{images.length}/12，第一张默认是识别图，Agent 会再判断）</span></div>
      <div
        className={cn('mt-2 flex flex-wrap gap-2.5 rounded-2xl border-2 border-dashed p-3 transition', over ? 'border-primary bg-accent' : 'border-border bg-muted/40')}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
      >
        {images.map((im, i) => (
          <div key={i} className="relative w-28 overflow-hidden rounded-xl bg-white ring-1 ring-border">
            <img src={im.dataUrl} alt={im.name} className="h-20 w-full bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:12px_12px] object-contain" />
            {i === 0 ? <span className="absolute top-1 left-1 rounded-full bg-primary px-1.5 text-[10px] text-white">识别图</span> : null}
            <button aria-label="移除" disabled={busy} onClick={() => setImages((p) => p.filter((_, j) => j !== i))} className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-slate-900/60 text-white">
              <X className="size-3" />
            </button>
            <div className="truncate px-2 py-1 text-[11px] text-slate-600" title={im.name}>{im.name}</div>
          </div>
        ))}
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy || reading || images.length >= 12}
          className="flex h-[104px] w-28 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white text-xs text-muted-foreground hover:border-primary hover:text-primary"
        >
          {reading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          {reading ? '读取中' : '添加图片'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <div className="mb-1.5 text-sm font-semibold">讲解语言</div>
          <div className="flex flex-wrap gap-1.5">
            {LANG_KEYS.map((k) => (
              <button
                key={k}
                disabled={busy || k === 'zh'}
                aria-pressed={langs.includes(k)}
                onClick={() => setLangs((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))}
                className={cn('h-8 rounded-full px-3 text-xs font-medium ring-1 transition', langs.includes(k) ? 'bg-accent text-accent-foreground ring-primary' : 'bg-white text-slate-600 ring-border')}
              >
                {LANG_NAMES[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Link to="/settings" className="text-xs text-muted-foreground hover:text-primary">模型：{PRESETS[cfg.provider].name}{cfg.model ? `（${cfg.model}）` : ''}</Link>
          <Button size="lg" onClick={run} disabled={busy || reading || noKey}>
            {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {busy ? '生成中' : '生成 AR 作品'}
          </Button>
        </div>
      </div>

      {noKey ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          <KeyRound className="size-4" />
          还没有填写模型的 API Key，Agent 暂时不能生成。
          <Button size="sm" variant="secondary" onClick={() => nav('/settings')}>去填写</Button>
        </div>
      ) : null}
      {progress ? (
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-live="polite">
          {STEP_ORDER.map((s, i) => (
            <span key={s} className={cn('flex items-center gap-1 rounded-full px-3 py-1 text-xs', i === stepIdx ? 'bg-accent font-semibold text-accent-foreground' : i < stepIdx ? 'text-emerald-600' : 'bg-muted text-muted-foreground')}>
              {i < stepIdx ? <Check className="size-3.5" /> : i === stepIdx ? <Loader2 className="size-3.5 animate-spin" /> : null}
              {STEP_LABELS[s]}
            </span>
          ))}
          <span className="text-xs text-muted-foreground">{progress.detail}</span>
        </div>
      ) : null}
      {error ? <div role="alert" className="mt-3 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</div> : null}
    </Card>
  );
}
