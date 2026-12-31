/* GIF 动图播放：逐帧解码后画到 canvas 上，作为贴图使用 */
import { decompressFrames, parseGIF, type ParsedFrame } from 'gifuct-js';

export interface GifPlayer {
  canvas: HTMLCanvasElement;
  tick: (dt: number) => void;
  onFrame: (() => void) | null;
  dispose: () => void;
}

export async function createGifPlayer(src: string): Promise<GifPlayer | null> {
  let buf: ArrayBuffer;
  try {
    buf = await (await fetch(src)).arrayBuffer();
  } catch {
    return null;
  }
  let frames: ParsedFrame[];
  let W = 1, H = 1;
  try {
    const gif = parseGIF(buf);
    frames = decompressFrames(gif, true);
    W = gif.lsd.width;
    H = gif.lsd.height;
  } catch {
    return null;
  }
  if (!frames.length) return null;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const patch = document.createElement('canvas');
  const pg = patch.getContext('2d');
  if (!g || !pg) return null;
  let idx = -1, acc = 0, prev: ParsedFrame | null = null;
  const draw = (i: number) => {
    if (prev && prev.disposalType === 2) g.clearRect(prev.dims.left, prev.dims.top, prev.dims.width, prev.dims.height);
    if (i === 0) g.clearRect(0, 0, W, H);
    const f = frames[i];
    patch.width = f.dims.width;
    patch.height = f.dims.height;
    const img = pg.createImageData(f.dims.width, f.dims.height);
    img.data.set(f.patch);
    pg.putImageData(img, 0, 0);
    g.drawImage(patch, f.dims.left, f.dims.top);
    prev = f;
    player.onFrame?.();
  };
  const player: GifPlayer = {
    canvas,
    onFrame: null,
    tick(dt) {
      if (idx < 0) {
        idx = 0;
        draw(0);
        return;
      }
      acc += dt * 1000;
      const delay = Math.max(20, frames[idx].delay || 100);
      if (acc < delay) return;
      acc -= delay;
      idx = (idx + 1) % frames.length;
      draw(idx);
    },
    dispose() {
      frames = [];
    },
  };
  player.tick(0);
  return player;
}
