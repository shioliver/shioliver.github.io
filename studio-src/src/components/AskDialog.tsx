/* 统一的确认 / 输入对话框，替代浏览器自带的 confirm、prompt（iPad 上样式一致，不会被拦截） */
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface AskReq {
  kind: 'confirm' | 'prompt';
  title: string;
  desc?: string;
  ok?: string;
  danger?: boolean;
  value?: string;
  placeholder?: string;
  resolve: (v: string | boolean | null) => void;
}
const useAsk = create<{ req: AskReq | null; set: (r: AskReq | null) => void }>()((set) => ({ req: null, set: (req) => set({ req }) }));

/** 确认框：点「确定」返回 true，取消或关闭返回 false */
export function askConfirm(o: { title: string; desc?: string; ok?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => useAsk.getState().set({ kind: 'confirm', ...o, resolve: (v) => resolve(v === true) }));
}
/** 输入框：返回输入的文字，取消返回 null */
export function askText(o: { title: string; desc?: string; value?: string; placeholder?: string; ok?: string }): Promise<string | null> {
  return new Promise((resolve) => useAsk.getState().set({ kind: 'prompt', ...o, resolve: (v) => resolve(typeof v === 'string' ? v : null) }));
}

export function AskHost() {
  const req = useAsk((s) => s.req);
  const [val, setVal] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (req) setVal(req.value || '');
  }, [req]);
  const done = (v: string | boolean | null) => {
    req?.resolve(v);
    useAsk.getState().set(null);
  };
  return (
    <Dialog open={!!req} onOpenChange={(o) => { if (!o) done(req?.kind === 'prompt' ? null : false); }}>
      {req ? (
        <DialogContent
          title={req.title}
          description={req.desc}
          className="w-[min(420px,94vw)]"
          onOpenAutoFocus={(e) => { if (req.kind === 'prompt') { e.preventDefault(); window.setTimeout(() => inputRef.current?.select(), 0); } }}
        >
          <form onSubmit={(e) => { e.preventDefault(); done(req.kind === 'prompt' ? val : true); }}>
            {req.kind === 'prompt' ? <Input ref={inputRef} value={val} placeholder={req.placeholder} onChange={(e) => setVal(e.target.value)} aria-label={req.title} /> : null}
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => done(req.kind === 'prompt' ? null : false)}>取消</Button>
              <Button type="submit" variant={req.danger ? 'destructive' : 'default'}>{req.ok || '确定'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
