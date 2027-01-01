/* 工作台主体：和 Agent 对话。先流式回复理解与方案，确认后生成 AR 作品，可随时停止 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Check, ChevronDown, Loader2, Plus, Sparkles, Square, X } from 'lucide-react';
import { cn, errMsg } from '@/lib/utils';
import { qk } from '@/hooks/api';
import { prepareAgentImage, type AgentImage } from '@/features/agent/images';
import { buildWork, planWork, STEP_LABELS, STEP_ORDER, type Plan, type Progress } from '@/features/agent/generate';
import { PlanCard } from './PlanCard';
import { chatStream, type ChatMessage } from '@/features/agent/llm';
import { useModelConfig, useModelStore, type ProviderId } from '@/features/agent/modelStore';
import { useWorkbenchStore, zoneProject } from '@/lib/projects';

const MODELS: { id: ProviderId; label: string }[] = [
  { id: 'openai', label: 'GPT' },
  { id: 'deepseek', label: 'DeepSeek' },
];
const SYSTEM = `你是 AR Studio 的创作助手，帮用户把想法变成可以扫码的 AR 作品。
回答要求：中文、简洁、分条；不要使用 Markdown 加粗符号。
用户上传了图片时：先用 3~6 条说明你打算怎么做（哪张当识别图、放哪些热点和卡片、什么动画和事件、几种语言），最后一句提示用户点「开始生成」。
用户没上传图片时：回答问题或给建议，并说明需要准备哪些图片（识别图海报、卡片图、透明背景素材等），提示点输入框左下角的 + 上传。
不要编造用户没提供的事实数据。`;

interface Turn { role: 'user' | 'agent'; text: string; images?: string[]; error?: boolean; plan?: boolean }

export function Composer() {
  const cfg = useModelConfig();
  const setProvider = useModelStore((s) => s.setProvider);
  const zone = useWorkbenchStore((s) => s.zone);
  const nav = useNavigate();
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState('');
  const [images, setImages] = useState<AgentImage[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [building, setBuilding] = useState(false);
  const [menu, setMenu] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const lastReq = useRef('');
  const cur = MODELS.find((m) => m.id === cfg.provider) || { id: cfg.provider, label: '自定义' };
  const busy = streaming || building || planning;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [turns, progress]);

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

  async function send() {
    const q = prompt.trim();
    if (busy || (!q && !images.length)) return;
    if (!cfg.apiKey) return setError(`还没有填写 ${cur.label} 的 API Key，请到「设置 → 模型接口」填写`);
    setError('');
    const userTurn: Turn = { role: 'user', text: q || '（上传了图片）', images: images.map((im) => im.dataUrl) };
    const history = turns.filter((t) => !t.error);
    const next = [...turns, userTurn, { role: 'agent' as const, text: '', plan: images.length > 0 }];
    setTurns(next);
    setPrompt('');
    lastReq.current = [lastReq.current, q].filter(Boolean).join('\n');
    const msgs: ChatMessage[] = [
      { role: 'system', content: SYSTEM },
      ...history.slice(-8).map((t) => ({ role: (t.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant', content: t.text })),
      { role: 'user', content: `${q || '请根据图片规划 AR 作品'}\n\n已上传图片：${images.length ? images.map((im, i) => `${i + 1}.「${im.name}」${im.w}×${im.h}${im.features.transparentRatio > 0.2 ? '（有透明背景）' : ''}`).join('；') : '无'}` },
    ];
    const ac = new AbortController();
    abortRef.current = ac;
    setStreaming(true);
    try {
      await chatStream(cfg, { messages: msgs, signal: ac.signal, maxTokens: 1200 }, (d) => {
        setTurns((ts) => {
          const c = [...ts];
          const last = c[c.length - 1];
          c[c.length - 1] = { ...last, text: last.text + d };
          return c;
        });
      });
    } catch (e) {
      setTurns((ts) => {
        const c = [...ts];
        const last = c[c.length - 1];
        c[c.length - 1] = { ...last, text: (last.text ? last.text + '\n' : '') + errMsg(e), error: !last.text, plan: last.plan && !!last.text };
        return c;
      });
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
    if (images.length && !ac.signal.aborted) await makePlan(q);
  }

  /** 出方案 / 按意见改方案（结构化，生成时严格照做） */
  async function makePlan(feedback: string) {
    const ac = new AbortController();
    abortRef.current = ac;
    setPlanning(true);
    try {
      const p = await planWork(cfg, { prompt: lastReq.current, images, langs: ['zh', 'en'], prev: plan, feedback, signal: ac.signal }, setProgress);
      setPlan(p);
    } catch (e) {
      setTurns((t) => [...t, { role: 'agent', text: '整理方案失败：' + errMsg(e), error: true }]);
    } finally {
      setPlanning(false);
      setProgress(null);
      abortRef.current = null;
    }
  }

  async function build() {
    if (building || !images.length || !plan) return;
    setBuilding(true);
    setError('');
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const { scene, notes } = await buildWork(cfg, { plan, images, langs: ['zh', 'en'], project: zoneProject(zone), signal: ac.signal }, setProgress);
      try {
        sessionStorage.setItem(`agent-notes:${scene.id}`, JSON.stringify(notes));
      } catch {
        /* ignore */
      }
      qc.invalidateQueries({ queryKey: qk.scenes });
      setTurns((t) => [...t, { role: 'agent', text: `已生成「${scene.settings.name}」，正在打开编辑器…\n${notes.join('\n')}` }]);
      nav(`/editor/${scene.id}`);
    } catch (e) {
      setTurns((t) => [...t, { role: 'agent', text: errMsg(e), error: true }]);
    } finally {
      setBuilding(false);
      setProgress(null);
      abortRef.current = null;
    }
  }
  const stop = () => abortRef.current?.abort();
  const reset = () => {
    stop();
    setTurns([]);
    setImages([]);
    setPlan(null);
    lastReq.current = '';
    setError('');
  };
  const stepIdx = progress ? STEP_ORDER.indexOf(progress.step) : -1;
  const lastAgent = [...turns].reverse().find((t) => t.role === 'agent');
  void lastAgent;
  const canBuild = !busy && images.length > 0 && !!plan && !!plan.hotspots?.length;

  return (
    <div className="w-full">
      {turns.length ? (
        <div className="mb-4 rounded-[28px] bg-white/70 ring-1 ring-border">
          <div className="flex items-center justify-between px-5 pt-3">
            <span className="text-xs font-semibold text-slate-500">对话</span>
            <button onClick={reset} disabled={building} className="text-xs text-muted-foreground hover:text-foreground">新对话</button>
          </div>
          <div ref={listRef} className="scrollbar-thin max-h-[46vh] space-y-3 overflow-y-auto px-5 py-3" aria-live="polite">
            {turns.map((t, i) => (
              <div key={i} className={cn('flex', t.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[88%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap', t.role === 'user' ? 'bg-primary text-white' : t.error ? 'bg-red-50 text-red-600' : 'bg-white text-slate-700 ring-1 ring-border')}>
                  {t.images?.length ? (
                    <div className="mb-2 flex flex-wrap gap-1.5">{t.images.map((src, j) => <img key={j} src={src} alt="" className="size-12 rounded-lg object-cover ring-1 ring-white/50" />)}</div>
                  ) : null}
                  {t.text || (streaming && i === turns.length - 1 ? <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />正在思考</span> : '')}
                  {streaming && i === turns.length - 1 && t.text ? <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-slate-400 align-middle" /> : null}
                </div>
              </div>
            ))}
            {plan ? <PlanCard plan={plan} images={images} onChange={setPlan} disabled={busy} /> : null}
            {planning && !progress ? <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />正在整理成方案…</div> : null}
            {progress ? (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white px-4 py-3 ring-1 ring-border">
                {STEP_ORDER.map((s, i) => (
                  <span key={s} className={cn('flex items-center gap-1 rounded-full px-3 py-1 text-xs', i === stepIdx ? 'bg-accent font-semibold text-accent-foreground' : i < stepIdx ? 'text-emerald-600' : 'bg-muted text-muted-foreground')}>
                    {i < stepIdx ? <Check className="size-3.5" /> : i === stepIdx ? <Loader2 className="size-3.5 animate-spin" /> : null}
                    {STEP_LABELS[s]}
                  </span>
                ))}
                <span className="w-full text-xs text-muted-foreground">{progress.detail}</span>
              </div>
            ) : null}
          </div>
          {canBuild ? (
            <div className="flex items-center gap-2 border-t px-5 py-3">
              <span className="flex-1 text-xs text-muted-foreground">方案共 {plan?.hotspots?.length || 0} 个热点，不满意可以直接改，或在下面说要怎么改</span>
              <button onClick={build} className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-white shadow-float"><Sparkles className="size-4" />按这个方案生成</button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn('rounded-[28px] bg-white p-3 shadow-[0_12px_40px_-12px_rgba(15,23,42,.18)] ring-1 transition', over ? 'ring-2 ring-primary' : 'ring-border focus-within:ring-primary/60')}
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
          aria-label="告诉 Agent 你想做什么"
          rows={turns.length ? 2 : 3}
          value={prompt}
          disabled={building}
          onChange={(e) => setPrompt(e.target.value)}
          onPaste={(e) => { const fs = Array.from(e.clipboardData.files || []); if (fs.length) { e.preventDefault(); addFiles(fs); } }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
          placeholder={turns.length ? '继续说要怎么改，回车发送' : '描述你想要的 AR 作品，例如：图一是海报，扫描后地图浮起来，点击地标弹出卡片并讲解'}
          className="block w-full resize-none bg-transparent px-3 py-2 text-[15.5px] leading-relaxed outline-none placeholder:text-slate-400"
        />
        <div className="flex items-center gap-2 px-1 pt-1">
          <button aria-label="上传图片" title="上传图片（也可以拖进来或粘贴）" onClick={() => fileRef.current?.click()} disabled={busy || reading || images.length >= 12} className="grid size-10 place-items-center rounded-full text-slate-500 ring-1 ring-border transition hover:bg-muted hover:text-primary disabled:opacity-40">
            {reading ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-5" />}
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          <div className="relative">
            <button aria-haspopup="listbox" aria-expanded={menu} onClick={() => setMenu((v) => !v)} disabled={busy} className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-slate-600 ring-1 ring-border transition hover:bg-muted">
              <span className={cn('size-2 rounded-full', cfg.apiKey ? 'bg-emerald-500' : 'bg-amber-400')} />
              {cur.label}
              <ChevronDown className="size-4 text-slate-400" />
            </button>
            {menu ? (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div role="listbox" className="absolute bottom-12 left-0 z-20 w-44 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-border">
                  {MODELS.map((m) => (
                    <button key={m.id} role="option" aria-selected={cfg.provider === m.id} onClick={() => { setProvider(m.id); setMenu(false); setError(''); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted">
                      <span className="flex-1">{m.label}</span>
                      {cfg.provider === m.id ? <Check className="size-4 text-primary" /> : null}
                    </button>
                  ))}
                  <button onClick={() => { setMenu(false); nav('/settings'); }} className="mt-1 w-full rounded-xl border-t px-3 py-2 text-left text-xs text-muted-foreground hover:bg-muted">设置 Key 和接口…</button>
                </div>
              </>
            ) : null}
          </div>
          {busy ? (
            <button aria-label="停止" title="停止" onClick={stop} className="ml-auto grid size-10 place-items-center rounded-full bg-ink text-white"><Square className="size-4 fill-current" /></button>
          ) : (
            <button aria-label="发送" onClick={send} disabled={reading} className={cn('ml-auto grid size-10 place-items-center rounded-full text-white transition', prompt.trim() || images.length ? 'bg-primary shadow-float hover:brightness-110' : 'bg-slate-300')}>
              <ArrowUp className="size-5" />
            </button>
          )}
        </div>
      </div>
      {error ? <div role="alert" className="mt-3 rounded-2xl bg-red-50 px-4 py-2.5 text-center text-sm text-red-600">{error}</div> : null}
    </div>
  );
}
