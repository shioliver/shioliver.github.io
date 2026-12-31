/* 拍照分享海报：AR 画面 + 标题 + 二维码，长按保存或下载 */
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Loader2, Share2, X } from 'lucide-react';

async function composePoster(photo: HTMLCanvasElement, title: string, theme: string, url: string): Promise<string> {
  const W = 1080;
  const ph = Math.round((photo.height / Math.max(1, photo.width)) * W);
  const band = 300;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = ph + band;
  const g = c.getContext('2d');
  if (!g) return photo.toDataURL('image/jpeg', 0.9);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, c.height);
  g.drawImage(photo, 0, 0, W, ph);
  g.fillStyle = theme;
  g.fillRect(0, ph, W, 10);
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, url, { width: 220, margin: 1, color: { dark: '#0b1220', light: '#ffffff' } });
  g.drawImage(qr, W - 260, ph + 50, 220, 220);
  const font = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
  g.fillStyle = '#0b1220';
  g.font = `700 58px ${font}`;
  let t = title;
  while (g.measureText(t).width > W - 340 && t.length > 2) t = t.slice(0, -1);
  if (t !== title) t = t.slice(0, -1) + '…';
  g.fillText(t, 50, ph + 130);
  g.fillStyle = '#64748b';
  g.font = `500 34px ${font}`;
  g.fillText('扫码一起看 AR', 50, ph + 195);
  g.fillText(new Date().toLocaleDateString('zh-CN'), 50, ph + 250);
  return c.toDataURL('image/jpeg', 0.9);
}

export function SharePoster({ photo, title, theme, url, onClose }: { photo: HTMLCanvasElement; title: string; theme: string; url: string; onClose: () => void }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    composePoster(photo, title, theme, url)
      .then((d) => { if (alive) setSrc(d); })
      .catch(() => { if (alive) setSrc(photo.toDataURL('image/jpeg', 0.9)); });
    return () => { alive = false; };
  }, [photo, title, theme, url]);
  async function share() {
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], 'ar-photo.jpg', { type: 'image/jpeg' });
      const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) await nav.share({ files: [file], title });
      else download();
    } catch {
      /* 用户取消分享 */
    }
  }
  function download() {
    const a = document.createElement('a');
    a.href = src;
    a.download = `${title || 'AR'}-合影.jpg`;
    a.click();
  }
  return (
    <div className="absolute inset-0 z-[80] flex flex-col items-center justify-center gap-4 bg-ink/80 p-5 backdrop-blur-sm" role="dialog" aria-label="分享海报">
      <button aria-label="关闭" onClick={onClose} className="absolute top-[calc(14px+env(safe-area-inset-top))] right-4 grid size-10 place-items-center rounded-full bg-white/15 text-white"><X className="size-5" /></button>
      {src ? <img src={src} alt="分享海报" className="max-h-[68vh] max-w-full rounded-2xl shadow-2xl" /> : <Loader2 className="size-8 animate-spin text-white" />}
      <p className="text-center text-sm text-white/85">长按图片保存到相册，或点下面的按钮</p>
      <div className="flex gap-3">
        <button disabled={!src} onClick={share} className="flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-ink"><Share2 className="size-4" />分享</button>
        <button disabled={!src} onClick={download} className="flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white" style={{ background: theme }}><Download className="size-4" />保存</button>
      </div>
    </div>
  );
}
