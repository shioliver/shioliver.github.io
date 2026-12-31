/* AI 生成 3D 模型（Meshy）：一句话 → GLB → 加入素材库 */
import { useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { toast } from 'sonner';
import { Box, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { useEditorStore } from '@/stores/editor';
import { useUploadAsset } from '@/hooks/api';
import { errMsg } from '@/lib/utils';

export const useMeshyStore = create<{ key: string; setKey: (k: string) => void }>()(
  persist((set) => ({ key: '', setKey: (key) => set({ key: key.trim() }) }), { name: 'ar-studio-meshy' }),
);
const API = 'https://api.meshy.ai/openapi/v2/text-to-3d';
async function call(key: string, url: string, init?: RequestInit) {
  let r: Response;
  try {
    r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } });
  } catch {
    throw new Error('连不上 Meshy：可能是网络问题，或者 Meshy 不允许浏览器直接调用（需要后端转发）');
  }
  const t = await r.text();
  if (!r.ok) throw new Error(`Meshy 返回 ${r.status}：${t.slice(0, 160)}`);
  return JSON.parse(t) as Record<string, unknown>;
}

export function Ai3dDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { key, setKey } = useMeshyStore();
  const scene = useEditorStore((s) => s.scene);
  const upload = useUploadAsset();
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function run() {
    if (!scene || !prompt.trim()) return;
    setBusy(true);
    try {
      setMsg('提交生成任务…');
      const res = await call(key, API, { method: 'POST', body: JSON.stringify({ mode: 'preview', prompt: prompt.trim(), art_style: 'realistic', should_remesh: true }) });
      const id = String(res.result || '');
      if (!id) throw new Error('Meshy 没有返回任务编号');
      let glb = '';
      for (let i = 0; i < 120; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const t = await call(key, `${API}/${id}`);
        setMsg(`生成中 ${Number(t.progress || 0)}%（通常 1~3 分钟）`);
        if (t.status === 'SUCCEEDED') { glb = String((t.model_urls as Record<string, string> | undefined)?.glb || ''); break; }
        if (t.status === 'FAILED' || t.status === 'CANCELED') throw new Error('生成失败：' + JSON.stringify(t.task_error || t.status));
      }
      if (!glb) throw new Error('超时还没生成好，请稍后再试');
      setMsg('下载模型…');
      const blob = await (await fetch(glb)).blob();
      const a = await upload.mutateAsync({ sceneId: scene.id, file: new Blob([blob], { type: 'model/gltf-binary' }), name: prompt.trim().slice(0, 12), w: 1, h: 1, kind: 'model' });
      useEditorStore.getState().addAsset({ ...a, kind: 'model' });
      toast.success('3D 模型已加入素材库，点击或拖进画面使用');
      setMsg('');
      onOpenChange(false);
    } catch (e) {
      setMsg('');
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent title="AI 生成 3D 模型" description="用 Meshy 把一句话变成 GLB 模型，自动加入素材库">
        <div className="space-y-3">
          <Label htmlFor="meshy-key">Meshy API Key（只保存在本机浏览器）</Label>
          <Input id="meshy-key" type="password" value={key} placeholder="msy_..." onChange={(e) => setKey(e.target.value)} />
          <Label htmlFor="meshy-p">描述模型（建议英文效果更好）</Label>
          <Textarea id="meshy-p" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="例如：a cute cartoon panda mascot holding a red lantern" />
          {msg ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{msg}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>关闭</Button>
          <Button onClick={run} disabled={busy || !key || !prompt.trim()}>{busy ? <Loader2 className="animate-spin" /> : <Box />}{busy ? '生成中' : '生成'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
