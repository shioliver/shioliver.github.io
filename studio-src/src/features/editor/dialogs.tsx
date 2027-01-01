import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, CircleCheck, Loader2, Send } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useEditorStore } from '@/stores/editor';
import { usePublishScene, useSaveScene } from '@/hooks/api';
import { api } from '@/api';
import { compileMindTarget } from '@/lib/mind';
import { checkScene } from '@/features/scene/checks';
import { findSpot } from '@/features/scene/runtime';
import { ACTION_LABELS, TTS_TAGS } from '@/features/scene/constants';
import { env, guideUrl } from '@/config/env';
import { publishReady, usePublishStore } from '@/stores/publish';
import { publishWorkToGitHub, worksBase } from '@/lib/publish';
import { saveVersion } from '@/lib/versions';
import { useNavigate } from 'react-router-dom';
import { errMsg } from '@/lib/utils';
import type { SceneObject } from '@/types/scene';
import type { PublishResult } from '@/types/api';

type OpenProps = { open: boolean; onOpenChange: (v: boolean) => void };

export function QrDialog({ open, onOpenChange }: OpenProps) {
  const scene = useEditorStore((s) => s.scene);
  if (!scene) return null;
  const url = guideUrl(scene.slug);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="手机扫码查看" description="手机看到的是「已发布」的版本，草稿要先点「发布」" className="w-[min(420px,94vw)]">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="rounded-3xl bg-white p-4 shadow-soft ring-1 ring-border"><QRCodeSVG value={url} size={220} fgColor="#0b1220" /></div>
          <a href={url} target="_blank" rel="noreferrer" className="break-all text-sm text-primary">{url}</a>
          {env.useMock ? <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-700">当前是演示模式（没连后端），手机上看到的是内置演示场景，不包含这台电脑上的修改。</p> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CheckDialog({ open, onOpenChange }: OpenProps) {
  const scene = useEditorStore((s) => s.scene);
  if (!scene) return null;
  const items = open ? checkScene(scene) : [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="场景检查" description="发布前检查一遍，避免手机上出问题">
        <div className="space-y-2">
          {items.map((c, i) => (
            <div key={i} className="flex items-start gap-2.5 rounded-2xl bg-muted/60 p-3 text-sm">
              {c.level === 'ok' ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-500" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />}
              <span>{c.text}</span>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PublishDialog({ open, onOpenChange }: OpenProps) {
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const [result, setResult] = useState<PublishResult | null>(null);
  const [ghDone, setGhDone] = useState(false);
  const [note, setNote] = useState('');
  const pubCfg = usePublishStore();
  const nav = useNavigate();
  const save = useSaveScene();
  const publish = usePublishScene();
  const scene = useEditorStore((s) => s.scene);

  async function saveNow() {
    const st = useEditorStore.getState();
    const rev = st.rev;
    const saved = await save.mutateAsync(st.scene!);
    useEditorStore.getState().markSaved(saved.updatedAt, rev);
  }
  async function run() {
    const s0 = useEditorStore.getState().scene;
    if (!s0) return;
    setBusy(true);
    setResult(null);
    setGhDone(false);
    setLog([]);
    const add = (m: string) => setLog((l) => [...l, m]);
    try {
      add('保存草稿…');
      await saveNow();
      const scene = useEditorStore.getState().scene!;
      const ta = scene.assets[scene.target.asset];
      if (scene.settings.track === 'face') add('人脸作品，不需要生成识别数据');
      else if (!ta) throw new Error('还没有识别图');
      else if (!scene.target.mindUrl || scene.target.mindHash !== ta.hash) {
        add('生成识别数据（10~60 秒，请不要关闭页面）…');
        setPct(0);
        const bytes = await compileMindTarget(ta.src, (p) => setPct(Math.round(p)));
        setPct(null);
        add('上传识别数据…');
        const r = await api.uploadTargetMind(scene.id, bytes, ta.hash);
        useEditorStore.getState().patchTarget({ mindUrl: r.mindUrl, mindHash: r.mindHash });
        await saveNow();
      } else add('识别图没有变化，跳过生成');
      add('发布场景…');
      const res = await publish.mutateAsync(scene.id);
      useEditorStore.setState((st) => (st.scene ? { scene: { ...st.scene, status: 'published', publishedVersion: res.version, publishedAt: res.publishedAt } } : {}));
      if (env.useMock) {
        if (!publishReady(pubCfg)) throw new Error('还没有设置 GitHub 发布（仓库和令牌），手机暂时看不到。请先到「设置」里填写');
        const latest = useEditorStore.getState().scene!;
        await publishWorkToGitHub(pubCfg, latest, add, (d, n) => setPct(Math.round((d / n) * 100)));
        setPct(null);
        setGhDone(true);
      }
      await saveVersion(useEditorStore.getState().scene!, res.version, note).catch(() => undefined);
      setNote('');
      setResult(res);
      add(`✅ 已发布 v${res.version}${env.useMock ? '，GitHub 大约 1 分钟后生效' : ''}`);
    } catch (e) {
      add('❌ ' + errMsg(e));
    } finally {
      setBusy(false);
      setPct(null);
    }
  }
  const url = scene ? guideUrl(scene.slug) : '';
  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent title="发布到手机导览" description="发布后，所有手机扫码看到的就是现在编辑的效果">
        {env.useMock ? (
          publishReady(pubCfg) ? (
            <p className="mb-3 rounded-2xl bg-brand-50 p-3 text-xs leading-relaxed text-brand-700">发布到 GitHub 仓库 {pubCfg.owner}/{pubCfg.repo} 的 {pubCfg.dir}/ 文件夹，所有手机扫码都能看到。</p>
          ) : (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-700">
              还没有设置 GitHub 发布，手机暂时看不到你的作品。
              <Button size="sm" variant="secondary" onClick={() => { onOpenChange(false); nav('/settings?tab=publish'); }}>去设置</Button>
            </div>
          )
        ) : null}
        <textarea
          value={note}
          rows={2}
          disabled={busy}
          aria-label="本次更新说明"
          onChange={(e) => setNote(e.target.value)}
          placeholder="本次更新说明（可选），例如：换了村史馆的卡片、加了问答"
          className="mb-3 block w-full resize-none rounded-xl border border-input bg-white px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <div className="space-y-1 rounded-2xl bg-ink p-4 font-mono text-xs text-slate-200">
          {log.length ? log.map((l, i) => <div key={i}>{l}</div>) : <div className="text-slate-400">点击「开始发布」：保存 → 生成识别数据（识别图变了才会生成）→ 发布</div>}
          {pct !== null ? (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
            </div>
          ) : null}
        </div>
        {result ? (
          <div className="mt-4 flex items-center gap-4 rounded-2xl bg-brand-50 p-4">
            <div className="rounded-xl bg-white p-2"><QRCodeSVG value={url} size={96} /></div>
            <div className="min-w-0 text-sm">
              <div className="font-semibold">手机扫码打开</div>
              <a className="break-all text-xs text-primary" href={url} target="_blank" rel="noreferrer">{url}</a>
              {ghDone ? <div className="mt-1 text-[11px] text-muted-foreground">GitHub 需要大约 1 分钟生效，打不开就稍等再刷新</div> : null}
              {ghDone && scene ? (
                <div className="mt-2 text-[11px]">
                  <div className="font-semibold text-slate-700">分享链接（带标题、描述和封面）</div>
                  <a className="break-all text-primary" href={`${worksBase(pubCfg.dir)}${scene.slug}/`} target="_blank" rel="noreferrer">{`${worksBase(pubCfg.dir)}${scene.slug}/`}</a>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {result ? (
          <div className="mt-3 space-y-1.5">
            <div className="text-xs font-semibold">嵌入到其他网页</div>
            <textarea
              readOnly
              rows={3}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl border bg-muted/50 p-2 font-mono text-[11px]"
              value={`<iframe src="${url}" allow="camera; microphone; autoplay; gyroscope; accelerometer; fullscreen" style="width:100%;height:680px;border:0;border-radius:16px"></iframe>`}
            />
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>关闭</Button>
          <Button onClick={run} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />}
            {busy ? '发布中…' : '开始发布'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ActionPreviewDialog({ def, onClose }: { def: SceneObject | null; onClose: () => void }) {
  const scene = useEditorStore((s) => s.scene);
  const lang = useEditorStore((s) => s.lang);
  if (!scene || !def) return null;
  const sp = findSpot(scene, def.click.spot);
  const card = scene.assets[def.click.card];
  const text = sp ? sp.text[lang] || sp.text.zh || '' : '';
  const speak = () => {
    if (!text || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = TTS_TAGS[lang];
    speechSynthesis.speak(u);
  };
  const targets = def.click.targets.map((t) => scene.objects.find((o) => o.id === t)?.name).filter(Boolean).join('、');
  return (
    <Dialog open={!!def} onOpenChange={(v) => { if (!v) { window.speechSynthesis?.cancel(); onClose(); } }}>
      <DialogContent title={`交互预览：${def.name}`} description={`点击后：${ACTION_LABELS[def.click.action]}`}>
        <div className="space-y-3">
          {def.click.action === 'card' ? (
            card ? <img src={card.src} alt="" className="mx-auto max-h-[46vh] rounded-2xl" /> : <p className="rounded-2xl bg-muted p-4 text-center text-sm text-muted-foreground">自动生成卡片：截取识别图上这个位置的画面</p>
          ) : null}
          {['show', 'hide', 'toggle'].includes(def.click.action) ? <p className="rounded-2xl bg-muted p-3 text-sm">目标：{targets || '（未选择）'}</p> : null}
          {def.click.action === 'link' ? <p className="rounded-2xl bg-muted p-3 text-sm break-all">打开：{def.click.url || '（未填写）'}</p> : null}
          {sp ? (
            <div className="rounded-2xl bg-brand-50 p-4 text-sm leading-relaxed" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
              <div className="mb-1 font-semibold">{sp.icon} {sp.name[lang] || sp.name.zh}</div>
              {text}
            </div>
          ) : null}
        </div>
        <DialogFooter>
          {sp ? <Button variant="secondary" onClick={speak}>🔊 朗读</Button> : null}
          <Button onClick={() => { window.speechSynthesis?.cancel(); onClose(); }}>好的</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
