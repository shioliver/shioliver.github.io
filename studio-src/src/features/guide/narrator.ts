/* 讲解播放器：优先播放 audio/{讲解编号}_{语言}.mp3，没有就用浏览器朗读 */
import type { I18nText, LangKey } from '@/types/scene';
import { TTS_TAGS } from '@/features/scene/constants';

export interface NarrItem { id: string; icon: string; name: I18nText; text: I18nText }
export interface NarrState { item: NarrItem | null; playing: boolean; progress: number }

function silentWav() {
  const n = 400, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function pickVoice(tag: string): SpeechSynthesisVoice | null {
  if (!window.speechSynthesis) return null;
  const p = tag.slice(0, 2).toLowerCase();
  let c = speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(p));
  if (p === 'zh') {
    const cn = c.filter((v) => /zh-cn|cmn|hans/i.test(v.lang) || /Xiaoxiao|Yunxi|Tingting|Huihui|Yaoyao|Mandarin/i.test(v.name));
    if (cn.length) c = cn;
  }
  return c.find((v) => /Natural|Online|Neural|Premium|Enhanced|Google/i.test(v.name)) || c[0] || null;
}

export class Narrator {
  private audio = new Audio();
  private token = 0;
  private listeners = new Set<() => void>();
  private files = new Map<string, boolean>();
  state: NarrState = { item: null, playing: false, progress: 0 };

  constructor(private getLang: () => LangKey, private audioBase: string, private hooks: { onNoVoice?: () => void; onPlay?: (item: NarrItem) => void; onEnd?: (item: NarrItem) => void } = {}) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getSnapshot = () => this.state;
  private set(p: Partial<NarrState>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((f) => f());
  }
  private async hasFile(url: string) {
    if (this.files.has(url)) return this.files.get(url)!;
    let ok = false;
    try {
      const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      ok = r.ok && !(r.headers.get('content-type') || '').includes('text/html');
    } catch {
      ok = false;
    }
    this.files.set(url, ok);
    return ok;
  }
  show(item: NarrItem) {
    this.set({ item, progress: 0 });
  }
  async play(item: NarrItem) {
    this.stop();
    const tok = ++this.token;
    this.set({ item, progress: 0, playing: true });
    this.hooks.onPlay?.(item);
    const lang = this.getLang();
    const url = `${this.audioBase}${item.id}_${lang}.mp3`;
    if (await this.hasFile(url)) {
      if (tok !== this.token) return;
      const a = this.audio;
      a.src = url;
      a.currentTime = 0;
      a.ontimeupdate = () => {
        if (a.duration) this.set({ progress: a.currentTime / a.duration });
      };
      a.onended = () => {
        if (tok === this.token) this.finish();
      };
      try {
        await a.play();
        return;
      } catch {
        /* 自动播放被拦截，退回朗读 */
      }
    }
    if (tok !== this.token) return;
    this.tts(item.text[lang] || item.text.zh || '', lang, tok);
  }
  private tts(text: string, lang: LangKey, tok: number) {
    const ss = window.speechSynthesis;
    if (!ss || !window.SpeechSynthesisUtterance) {
      this.hooks.onNoVoice?.();
      this.fakeProgress(text, tok);
      return;
    }
    const tag = TTS_TAGS[lang], voice = pickVoice(tag);
    if (!voice && ss.getVoices().length) this.hooks.onNoVoice?.();
    const parts = text.match(/[^。！？!?.]+[。！？!?.」”"]*/g) || [text];
    const total = text.length || 1;
    let done = 0, i = 0;
    const next = () => {
      if (tok !== this.token) return;
      if (i >= parts.length) {
        this.finish();
        return;
      }
      const part = parts[i++];
      const u = new SpeechSynthesisUtterance(part);
      u.lang = tag;
      if (voice) u.voice = voice;
      u.rate = lang === 'zh' ? 1 : 0.95;
      u.pitch = 1.05;
      u.onboundary = (e) => this.set({ progress: (done + (e.charIndex || 0)) / total });
      u.onend = () => {
        done += part.length;
        this.set({ progress: done / total });
        next();
      };
      u.onerror = () => {
        done += part.length;
        next();
      };
      ss.speak(u);
    };
    ss.cancel();
    window.setTimeout(next, 80);
  }
  private fakeProgress(text: string, tok: number) {
    const dur = Math.max(1500, text.length * 160), t0 = performance.now();
    const step = () => {
      if (tok !== this.token) return;
      const p = (performance.now() - t0) / dur;
      if (p >= 1) return this.finish();
      this.set({ progress: p, playing: true });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** 正常播完（不是被打断） */
  private finish() {
    const it = this.state.item;
    this.set({ progress: 1, playing: false });
    if (it) this.hooks.onEnd?.(it);
  }
  stop() {
    this.token++;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
    this.audio.pause();
    if (this.state.playing) this.set({ playing: false });
  }
  toggle() {
    if (this.state.playing) this.stop();
    else if (this.state.item) this.play(this.state.item);
  }
  /** 手机浏览器必须在用户触摸时先“解锁”声音 */
  unlock() {
    try {
      this.audio.src = silentWav();
      this.audio.play().catch(() => undefined);
    } catch {
      /* ignore */
    }
    try {
      if (window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        speechSynthesis.speak(u);
      }
    } catch {
      /* ignore */
    }
  }
}
