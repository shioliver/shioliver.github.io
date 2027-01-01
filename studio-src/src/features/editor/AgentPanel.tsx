/* 对话编辑：回复逐字出现；修改先预览（列出要改的地方、画面上高亮），点「应用」才生效，可撤销 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, MessageSquare, Send, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { selectedObject, useEditorStore } from '@/stores/editor';
import { sceneLangs } from '@/features/scene/normalize';
import { cn, errMsg } from '@/lib/utils';
import { runEditAgent, type AgentTurn, type EditResult } from '@/features/agent/editAgent';
import { PRESETS, useModelConfig } from '@/features/agent/modelStore';

const SUGGESTIONS = ['所有标签改成上下浮动', '扫到海报 2 秒后让所有标签依次闪一下', '加一道问答题', '讲解改得更口语化一点'];
const PREVIEW_KEY = 'ar-studio-agent-preview';

interface Pending { res: EditResult; base: string; turn: number }

export function AgentPanel() {
  const scene = useEditorStore((s) => s.scene)!;
  const sel = useEditorStore(selectedObject);
  const cfg = useModelConfig();
  const nav = useNavigate();
  const [history, setHistory] = useState<AgentTurn[]>(() => {
    try {
      const n = JSON.parse(sessionStorage.getItem(`agent-notes:${scene.id}`) || 'null') as string[] | null;
      if (n && n.length) return [{ role: 'agent', text: `作品已生成。\n${n.join('\n')}\n\n接下来可以直接告诉我要怎么改。` }];
    } catch {
      /* ignore */
    }
    return [];
  });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState('');
  const [steps, setSteps] = useState<string[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [preview, setPreview] = useState(() => localStorage.getItem(PREVIEW_KEY) !== '0');
  const listRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const flashTimer = useRef(0);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [history.length, busy, steps.length, live, pending]);
  useEffect(() => () => { window.clearTimeout(flashTimer.current); useEditorStore.getState().setFlash([]); }, []);
  const langs = sceneLangs(scene);
  const nameOf = (id: string, s = pending?.res.scene) => (s || useEditorStore.getState().scene)?.objects.find((o) => o.id === id)?.name || id;

  function flash(ids: string[], ms = 0) {
    window.clearTimeout(flashTimer.current);
    useEditorStore.getState().setFlash(ids);
    if (ms) flashTimer.current = window.setTimeout(() => useEditorStore.getState().setFlash([]), ms);
  }
  function apply(p: Pending) {
    const st = useEditorStore.getState();
    if (JSON.stringify(st.scene?.objects) !== p.base) {
      // 预览期间手动改过：以 Agent 的结果为准，但提醒可以撤销
      setHistory((h) => [...h, { role: 'agent', text: '注意：预览期间你手动改过场景，应用后会被 Agent 的结果覆盖，可以用 Ctrl+Z 撤销。' }]);
    }
    st.replaceScene(p.res.scene);
    setHistory((h) => h.map((t, i) => (i === p.turn ? { ...t, text: t.text + '\n\n✓ 已应用' } : t)));
    setPending(null);
    flash([...p.res.added, ...p.res.changed], 4000);
  }
  function discard() {
    if (!pending) return;
    setHistory((h) => h.map((t, i) => (i === pending.turn ? { ...t, text: t.text + '\n\n已放弃这次修改' } : t)));
    setPending(null);
    flash([]);
  }

  async function send(msg?: string) {
    const q = (msg ?? text).trim();
    if (!q || busy) return;
    if (pending) discard();
    const next: AgentTurn[] = [...history, { role: 'user', text: q }];
    setHistory(next);
    setText('');
    setBusy(true);
    setSteps([]);
    setLive('');
    const log: string[] = [];
    const ac = new AbortController();
    abortRef.current = ac;
    const before = useEditorStore.getState().scene!;
    try {
      const r = await runEditAgent(cfg, before, langs, history, q, sel?.name, (x) => { log.push(x); setSteps([...log]); }, {
        signal: ac.signal,
        onDelta: (d) => setLive((t) => t + d),
      });
      const turn: AgentTurn = { role: 'agent', text: r.reply, changes: r.changes, steps: log };
      const all = [...next, turn];
      setHistory(all);
      if (r.changes.length) {
        const p: Pending = { res: r, base: JSON.stringify(before.objects), turn: all.length - 1 };
        if (preview) {
          setPending(p);
          flash([...r.changed]);
        } else apply(p);
      }
    } catch (e) {
      setHistory([...next, { role: 'agent', text: errMsg(e), error: true }]);
    } finally {
      setBusy(false);
      setLive('');
      abortRef.current = null;
    }
  }

  const P = pending?.res;
  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-3xl shadow-soft ring-1 ring-white">
      <div className="flex items-center gap-2 border-b px-5 py-3">
        <div className="grid size-8 place-items-center rounded-xl bg-accent text-primary"><MessageSquare className="size-4 stroke-[1.75]" /></div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">对话编辑</div>
          <div className="truncate text-[11px] text-muted-foreground">{PRESETS[cfg.provider].name}{cfg.model ? ` · ${cfg.model}` : ''}{sel ? ` · 已选中「${sel.name}」` : ''}</div>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground" title="打开后，Agent 的修改先预览，点「应用」才生效">
          先预览
          <Switch checked={preview} onCheckedChange={(v) => { setPreview(v); localStorage.setItem(PREVIEW_KEY, v ? '1' : '0'); }} />
        </label>
      </div>
      <div ref={listRef} className="scrollbar-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3" aria-live="polite">
        {!history.length ? (
          <div className="rounded-2xl bg-muted/70 p-3 text-[13px] leading-relaxed">
            可以直接用一句话改这个作品：调整位置大小、换动画、设置事件和问答、增删标签、重写或翻译讲解。修改会先给你预览，确认后才生效，应用后也能用 Ctrl+Z 撤销。
          </div>
        ) : null}
        {history.map((t, i) => (
          <div key={i} className={cn('max-w-[92%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap', t.role === 'user' ? 'ml-auto bg-primary text-white' : t.error ? 'bg-red-50 text-red-600' : 'bg-muted/70')}>
            {t.text}
            {t.steps && t.steps.length ? (
              <details className="mt-1.5 text-[11px] text-slate-500"><summary className="cursor-pointer select-none">查看过程（{t.steps.length} 步）</summary><ol className="mt-1 list-decimal space-y-0.5 pl-4">{t.steps.map((x, j) => <li key={j}>{x}</li>)}</ol></details>
            ) : null}
          </div>
        ))}
        {busy ? (
          <div className="max-w-[92%] rounded-2xl bg-muted/70 px-3 py-2 text-[13px] leading-relaxed">
            {live ? <span className="whitespace-pre-wrap">{live}<span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-slate-400 align-middle" /></span> : <span className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />正在思考</span>}
            {steps.length ? <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-[11px] text-slate-500">{steps.map((x, j) => <li key={j}>{x}</li>)}</ol> : null}
          </div>
        ) : null}
        {P ? (
          <div className="rounded-2xl bg-white p-3 ring-2 ring-amber-300" role="region" aria-label="修改预览">
            <div className="mb-1.5 text-xs font-semibold text-amber-700">准备修改（还没生效，画面上橙色闪动的是要改的物体）</div>
            <ul className="space-y-1 text-[12px] text-slate-700">
              {P.added.length ? <li>新增 {P.added.length} 个：{P.added.map((id) => `「${nameOf(id)}」`).join('')}</li> : null}
              {P.removed.length ? <li className="text-red-600">删除 {P.removed.length} 个：{P.removed.map((n) => `「${n}」`).join('')}</li> : null}
              {P.changed.length ? (
                <li>
                  修改 {P.changed.length} 个：
                  {P.changed.map((id) => (
                    <button key={id} onClick={() => { useEditorStore.getState().select(id); flash([id]); }} className="mr-1 underline decoration-dotted underline-offset-2 hover:text-primary">「{nameOf(id)}」</button>
                  ))}
                </li>
              ) : null}
              {P.other.length ? <li>另外改了：{P.other.join('、')}</li> : null}
            </ul>
            <details className="mt-1.5 text-[11px] text-slate-500"><summary className="cursor-pointer select-none">每一步的详情（{P.changes.length} 条）</summary><ul className="mt-1 list-disc space-y-0.5 pl-4">{P.changes.map((c, j) => <li key={j}>{c}</li>)}</ul></details>
            <div className="mt-2.5 flex gap-2">
              <Button size="sm" className="flex-1" onClick={() => apply(pending!)}><Check />应用</Button>
              <Button size="sm" variant="secondary" onClick={discard}><X />放弃</Button>
            </div>
          </div>
        ) : null}
      </div>
      <div className="space-y-2 border-t px-4 py-3">
        {!cfg.apiKey ? (
          <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
            还没有填写 API Key<Button size="sm" variant="secondary" className="ml-auto" onClick={() => nav('/settings')}>去填写</Button>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button key={s} disabled={busy || !cfg.apiKey} onClick={() => send(s)} className="rounded-full bg-white px-2.5 py-1 text-[11px] text-slate-600 ring-1 ring-border hover:text-primary hover:ring-primary">{s}</button>
          ))}
        </div>
        <Textarea
          rows={2}
          value={text}
          aria-label="告诉 Agent 要怎么改"
          placeholder={pending ? '不满意可以直接说要怎么调，会放弃这次预览重新改' : '告诉 Agent 要怎么改，回车发送'}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
        />
        <div className="flex justify-end">
          {busy ? (
            <Button size="sm" variant="dark" onClick={() => abortRef.current?.abort()}><Square className="fill-current" />停止</Button>
          ) : (
            <Button size="sm" onClick={() => send()} disabled={!text.trim() || !cfg.apiKey}><Send />发送</Button>
          )}
        </div>
      </div>
    </div>
  );
}
