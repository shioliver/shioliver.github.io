import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { Copy, Download, ExternalLink, Image as ImageIcon, Smartphone } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageError, PageLoader } from '@/components/PageLoader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { useScene, useScenes } from '@/hooks/api';
import { absoluteUrl, guideUrl } from '@/config/env';
import { loadImage } from '@/lib/image';
import { errMsg } from '@/lib/utils';

const STEPS = ['用手机相机或微信「扫一扫」扫描二维码', '点「打开相机扫描海报」，允许使用相机', '把镜头对准海报画面，AR 内容就会浮现', '点地标听讲解，右下角可切换 5 种语言'];

export default function GuideLauncherPage() {
  const scenes = useScenes();
  const [sp] = useSearchParams();
  const [sel, setSel] = useState(sp.get('scene') || '');
  const cur = scenes.data?.find((s) => s.id === sel) ?? scenes.data?.[0];
  const sceneQ = useScene(cur?.id ?? '');
  if (scenes.isLoading) return <AppShell><PageLoader /></AppShell>;
  if (scenes.isError) return <AppShell><PageError error={scenes.error} /></AppShell>;
  if (!cur) return <AppShell><PageError error="还没有作品，先回到工作台创建一个" /></AppShell>;
  const url = guideUrl(cur.slug);
  const inner = absoluteUrl(`/guide/${cur.slug}?draft=${cur.id}&mode=float`);

  async function downloadPoster() {
    try {
      const sc = sceneQ.data;
      const ta = sc?.assets[sc.target.asset];
      if (!sc || !ta) throw new Error('场景还没加载完');
      const qr = document.getElementById('qr-download') as HTMLCanvasElement | null;
      if (!qr) throw new Error('二维码未生成');
      const img = await loadImage(ta.src);
      const W = 2000, H = 2900, c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d')!;
      const font = '"PingFang SC","Microsoft YaHei",sans-serif';
      g.fillStyle = '#eef2f7';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#0b1220';
      g.textAlign = 'center';
      g.font = `800 140px ${font}`;
      g.fillText(sc.settings.name, W / 2, 230);
      g.fillStyle = '#64748b';
      g.font = `600 50px ${font}`;
      g.fillText('AR 扫码导览 · 中文 / English / Français / Português / العربية', W / 2, 315);
      const ih = (1740 * img.height) / img.width;
      g.save();
      g.beginPath();
      g.roundRect(130, 380, 1740, ih, 60);
      g.clip();
      g.drawImage(img, 130, 380, 1740, ih);
      g.restore();
      const y = 380 + ih + 70;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.roundRect(130, y, 1740, H - y - 90, 60);
      g.fill();
      g.drawImage(qr, 190, y + 50, 480, 480);
      g.textAlign = 'left';
      g.fillStyle = '#1f6bff';
      g.font = `800 76px ${font}`;
      g.fillText('扫码开启 AR 导览', 740, y + 150);
      g.fillStyle = '#334155';
      g.font = `600 44px ${font}`;
      STEPS.slice(0, 3).forEach((s, i) => g.fillText(`${i + 1}. ${s}`, 740, y + 250 + i * 80));
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = `${sc.slug}-AR海报.png`;
      a.click();
    } catch (e) {
      toast.error('生成海报失败：' + errMsg(e));
    }
  }

  return (
    <AppShell>
      <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
        <div className="mx-auto">
          <div className="relative h-[720px] w-[350px] rounded-[48px] bg-ink p-3 shadow-2xl">
            <div className="absolute top-5 left-1/2 z-10 h-6 w-28 -translate-x-1/2 rounded-full bg-ink" />
            <iframe key={inner} src={inner} title="手机导览预览" allow="camera; autoplay; fullscreen; gyroscope; accelerometer" className="h-full w-full rounded-[38px] bg-white" />
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground">电脑上是「悬浮模式」预览，真机扫海报请用二维码</p>
        </div>
        <div className="space-y-5">
          <div>
            <h1 className="text-[28px] font-semibold tracking-tight">手机导览</h1>
            <p className="text-sm text-muted-foreground">把二维码印在海报上，游客扫码后用手机相机对准海报即可看到 AR 效果</p>
          </div>
          {scenes.data && scenes.data.length > 1 ? (
            <NativeSelect className="max-w-xs" value={cur.id} onChange={(e) => setSel(e.target.value)}>
              {scenes.data.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </NativeSelect>
          ) : null}
          <Card className="flex flex-wrap items-center gap-6 p-6">
            <div className="rounded-3xl bg-white p-4 ring-1 ring-border"><QRCodeSVG value={url} size={180} fgColor="#0b1220" /></div>
            <QRCodeCanvas id="qr-download" value={url} size={600} marginSize={2} className="hidden" />
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex items-center gap-2 font-semibold"><Smartphone className="size-4 text-primary" />{cur.name}</div>
              <div className="rounded-2xl bg-muted/70 px-3 py-2 font-mono text-xs break-all">{url}</div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(url).then(() => toast.success('已复制链接'), () => toast(url))}><Copy />复制链接</Button>
                <Button variant="secondary" onClick={() => { const c = document.getElementById('qr-download') as HTMLCanvasElement | null; if (!c) return; const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `${cur.slug}-二维码.png`; a.click(); }}><Download />下载二维码</Button>
                <Button onClick={downloadPoster}><ImageIcon />下载打印海报</Button>
                <Button variant="ghost" onClick={() => window.open(url, '_blank')}><ExternalLink />打开</Button>
              </div>
            </div>
          </Card>
          <div className="grid gap-3 sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <Card key={i} className="flex items-center gap-3 p-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-white">{i + 1}</span>
                <span className="text-sm">{s}</span>
              </Card>
            ))}
          </div>
          <Card className="p-5 text-xs leading-relaxed text-muted-foreground">
            <b className="text-foreground">兼容性：</b>iPhone 需 iOS 16.4+ 的 Safari；安卓用 Chrome / Edge / 微信。手机相机只能在 <b>HTTPS</b> 网址下打开。在微信里打不开相机时，点右上角「…」→「在浏览器打开」。
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
