/* 编辑器里的 Agent 对话：用一句话修改场景，每次修改都可以撤销 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, MessageSquare, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { selectedObject, useEditorStore } from '@/stores/editor';
import { LANG_KEYS } from '@/types/scene';
import { cn, errMsg } from '@/lib/utils';
import { runEditAgent, type AgentTurn } from '@/features/agent/editAgent';
import { PRESETS, useModelConfig } from '@/features/agent/modelStore';

const SUGGESTIONS = ['所有标签改成上下浮动', '扫到海报 2 秒后让所有标签依次闪一下', '做一个落地页，主题色用暖橙色', '讲解改得更口语化一点'];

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
  const [steps, setSteps] = useState<string[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [history.length, busy, steps.length]);
  const langs = LANG_KEYS.filter((k) => k === 'zh' || scene.narration.spots.some((s) => (s.text[k] || '').trim()));

  async function send(msg?: string) {
    const q = (msg ?? text).trim();
    if (!q || busy) return;
    const next: AgentTurn[] = [...history, { role: 'user', text: q }];
    setHistory(next);
    setText('');
    setBusy(true);
    setSteps([]);
    const log: string[] = [];
    try {
      const r = await runEditAgent(cfg, useEditorStore.getState().scene!, langs, history, q, sel?.name, (x) => { log.push(x); setSteps([...log]); });
      if (r.changes.length) useEditorStore.getState().replaceScene(r.scene);
      setHistory([...next, { role: 'agent', text: r.reply, changes: r.changes, steps: log }]);
    } catch (e) {
      setHistory([...next, { role: 'agent', text: errMsg(e), error: true }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-3xl shadow-soft ring-1 ring-white">
      <div className="flex items-center gap-2 border-b px-5 py-3">
        <div className="grid size-8 place-items-center rounded-xl bg-accent text-primary"><MessageSquare className="size-4 stroke-[1.75]" /></div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">对话编辑</div>
          <div className="truncate text-[11px] text-muted-foreground">{PRESETS[cfg.provider].name}{cfg.model ? ` · ${cfg.model}` : ''}{sel ? ` · 已选中「${sel.name}」` : ''}</div>
        </div>
      </div>
      <div ref={listRef} className="scrollbar-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3" aria-live="polite">
        {!history.length ? (
          <div className="rounded-2xl bg-muted/70 p-3 text-[13px] leading-relaxed">
            可以直接用一句话改这个作品：调整位置大小、换动画、改点击效果、增删标签、重写或翻译讲解。每次修改都能用 Ctrl+Z 撤销。
          </div>
        ) : null}
        {history.map((t, i) => (
          <div key={i} className={cn('max-w-[92%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap', t.role === 'user' ? 'ml-auto bg-primary text-white' : t.error ? 'bg-red-50 text-red-600' : 'bg-muted/70')}>
            {t.text}
            {t.steps && t.steps.length ? (
              <details className="mb-1.5 text-[11px] text-slate-500"><summary className="cursor-pointer select-none">查看思考过程（{t.steps.length} 步）</summary><ol className="mt-1 list-decimal space-y-0.5 pl-4">{t.steps.map((x, j) => <li key={j}>{x}</li>)}</ol></details>
            ) : null}
            {t.changes && t.changes.length ? <ul className="mt-1.5 list-disc pl-4 text-xs text-slate-500">{t.changes.map((c, j) => <li key={j}>{c}</li>)}</ul> : null}
          </div>
        ))}
        {busy ? (
          <div className="rounded-2xl bg-muted/70 px-3 py-2 text-[12px]">
            <div className="flex items-center gap-2 text-[13px] font-medium"><Loader2 className="size-3.5 animate-spin" />正在修改场景</div>
            {steps.length ? <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-slate-500">{steps.map((x, j) => <li key={j}>{x}</li>)}</ol> : null}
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
          placeholder="告诉 Agent 要怎么改，回车发送"
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
        />
        <div className="flex justify-end">
          <Button size="sm" onClick={() => send()} disabled={busy || !text.trim() || !cfg.apiKey}><Send />发送</Button>
        </div>
      </div>
    </div>
  );
}
