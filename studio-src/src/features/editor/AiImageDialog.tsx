/* AI 生成图片素材：一句话描述 → 图片 → 自动加入素材库 */
import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, ImagePlus } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label, NativeSelect, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useEditorStore } from '@/stores/editor';
import { useUploadAsset } from '@/hooks/api';
import { errMsg } from '@/lib/utils';
import { prepareImage } from '@/lib/image';
import { generateImage } from '@/features/agent/llm';
import { useModelConfig, useModelStore } from '@/features/agent/modelStore';

const IDEAS = ['卡通风格的村史馆介绍卡片，暖色调，圆角边框', '可爱的熊猫吉祥物，正面站立，透明背景', '中国风水墨祥云装饰，透明背景'];

export function AiImageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const cfg = useModelConfig();
  const imageModel = useModelStore((s) => s.imageModel);
  const scene = useEditorStore((s) => s.scene);
  const upload = useUploadAsset();
  const [prompt, setPrompt] = useState('');
  const [transparent, setTransparent] = useState(true);
  const [size, setSize] = useState('1024x1024');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  async function run() {
    if (!scene || !prompt.trim()) return;
    setBusy(true);
    setPreview('');
    try {
      const blob = await generateImage(cfg, imageModel, prompt.trim(), { transparent, size });
      const file = new File([blob], `${prompt.trim().slice(0, 12)}.png`, { type: 'image/png' });
      const img = await prepareImage(file, 1024);
      setPreview(img.dataUrl);
      const a = await upload.mutateAsync({ sceneId: scene.id, file: img.blob, name: img.name, w: img.w, h: img.h, kind: 'image' });
      useEditorStore.getState().addAsset({ ...a, kind: 'image', hash: a.hash || img.hash });
      toast.success('已加入素材库');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent title="生成图片" description={`用「模型接口」里的 Key 调用图片模型（${imageModel}），生成后自动加入素材库`}>
        <div className="space-y-3">
          <Label htmlFor="ai-img">描述想要的图片</Label>
          <Textarea id="ai-img" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="例如：卡通风格的图书馆介绍卡片，蓝白配色" />
          <div className="flex flex-wrap gap-1.5">
            {IDEAS.map((x) => <button key={x} onClick={() => setPrompt(x)} className="rounded-full bg-muted px-3 py-1 text-xs text-slate-600 hover:bg-accent">{x}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm"><Switch checked={transparent} onCheckedChange={setTransparent} />透明背景</label>
            <label className="flex items-center gap-2 text-sm">尺寸
              <NativeSelect value={size} onChange={(e) => setSize(e.target.value)} className="w-36">
                <option value="1024x1024">方形</option>
                <option value="1024x1536">竖版</option>
                <option value="1536x1024">横版</option>
              </NativeSelect>
            </label>
          </div>
          {preview ? <img src={preview} alt="生成结果" className="mx-auto max-h-60 rounded-2xl bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:14px_14px]" /> : null}
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>关闭</Button>
          <Button onClick={run} disabled={busy || !prompt.trim() || !cfg.apiKey}>
            {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
            {busy ? '生成中（约 20~60 秒）' : cfg.apiKey ? '生成' : '先填写 API Key'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
