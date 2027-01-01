import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Copy, Download, FileUp, MousePointerClick, Play, RotateCcw, Trash2, Volume2, X, ArrowDownToLine, RectangleHorizontal, RectangleVertical, Crosshair, Link2, Unlink2 } from 'lucide-react';
import { selectedObject, useEditorStore } from '@/stores/editor';
import { findSpot, objectLabel } from '@/features/scene/runtime';
import { normalizeScene } from '@/features/scene/normalize';
import { ACTION_LABELS, EFFECT_LABELS, ENTER_LABELS, LANG_NAMES, LOOP_LABELS, OBJECT_TYPE_LABELS, TTS_TAGS } from '@/features/scene/constants';
import { KeyframeEditor } from './KeyframeEditor';
import { ExperienceSettings } from './ExperienceSettings';
import { LANG_KEYS, type ActionType, type EnterType, type LoopType, type SceneObject, type Vec3 } from '@/types/scene';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn, fmtTime } from '@/lib/utils';
import { NumberInput, Row, Section, SwitchRow, TransformRow, Vec3Input } from './fields';
import { describeLayer } from './describe';
import { ObjectTypeIcon } from './typeIcons';

const r3 = (v: number) => Math.round(v * 1000) / 1000;

function Header({ icon, title, sub, badge, onClose }: { icon: React.ReactNode; title: React.ReactNode; sub: string; badge?: React.ReactNode; onClose?: () => void }) {
  return (
    <div className="flex items-start gap-3 px-5 pt-5 pb-3">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-primary">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="truncate text-[17px] font-bold tracking-tight">{title}</h3>
          {badge}
        </div>
        <p className="text-[11px] text-muted-foreground">{sub}</p>
      </div>
      {onClose ? (
        <button onClick={onClose} aria-label="关闭" className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted">
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

function ObjectInspector({ d, onPreview }: { d: SceneObject; onPreview: (d: SceneObject) => void }) {
  const scene = useEditorStore((s) => s.scene)!;
  const lang = useEditorStore((s) => s.lang);
  const lockScale = useEditorStore((s) => s.lockScale);
  const savedAt = useEditorStore((s) => s.savedAt);
  const st = useEditorStore.getState;
  const patch = (p: Partial<SceneObject>, commit = true) => st().patchObject(d.id, p, commit);
  const commit = () => st().commit();
  const sp = findSpot(scene, d.click.spot);
  const L = objectLabel(scene, d, lang);
  const asset = scene.assets[d.asset];
  const card = scene.assets[d.click.card];
  const asp = d.type === 'label' ? 0.32 : d.type === 'model' || d.type === 'effect' ? 1 : asset && asset.w ? asset.h / asset.w : 1;
  const wantKind = d.type === 'label' || d.type === 'effect' ? null : d.type;
  const kindAssets = Object.values(scene.assets).filter((a) => (a.kind || 'image') === wantKind);
  const audioAssets = Object.values(scene.assets).filter((a) => a.kind === 'audio');
  const imageAssets = Object.values(scene.assets).filter((a) => !a.kind || a.kind === 'image' || a.kind === 'gif');
  const setVec = (k: 'position' | 'rotation' | 'scale') => (i: number, v: number) => {
    if (k === 'scale' && lockScale) return patch({ scale: [v, v, v] }, false);
    const next = [...d[k]] as Vec3;
    next[i] = v;
    patch({ [k]: next } as Partial<SceneObject>, false);
  };
  const others = scene.objects.filter((o) => o.id !== d.id);
  const info = describeLayer(scene, d);
  const [tab, setTab] = useState('props');
  const isPic = (k?: string) => !k || k === 'image' || k === 'gif';
  const thumbs = [isPic(asset?.kind) ? asset?.src : '', card?.src].filter(Boolean) as string[];

  return (
    <>
      <Header
        icon={<ObjectTypeIcon d={d} className="size-[18px] stroke-[1.75]" />}
        title={<input value={d.name} aria-label="名称" onChange={(e) => patch({ name: e.target.value }, false)} onBlur={(e) => { if (!e.target.value.trim()) patch({ name: OBJECT_TYPE_LABELS[d.type] }); else commit(); }} className="w-full min-w-0 rounded-md bg-transparent px-1 -ml-1 outline-none hover:bg-muted focus:bg-white focus:ring-2 focus:ring-primary/20" />}
        sub={`上次保存：${fmtTime(savedAt)}`}
        badge={<Badge variant="muted">{OBJECT_TYPE_LABELS[d.type]}</Badge>}
        onClose={() => st().select(null)}
      />
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5">
        <div className="space-y-2 rounded-2xl bg-muted/60 p-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="w-10 shrink-0 text-muted-foreground">类型</span>
            <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{info.role}{asset ? ` · ${asset.name}` : ''}</span>
          </div>
          <div className="flex items-start gap-2 text-xs">
            <span className="w-10 shrink-0 pt-0.5 text-muted-foreground">事件</span>
            <button onClick={() => setTab('event')} className={cn('min-w-0 flex-1 text-left leading-relaxed hover:underline', info.interactive ? 'font-semibold text-primary' : 'text-muted-foreground')}>
              {info.interactive ? `点击 → ${info.effect}` : '无（只做展示），点这里添加'}
            </button>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="w-10 shrink-0 text-muted-foreground">出现</span>
            <span className="min-w-0 flex-1 truncate text-slate-700">{info.appear}</span>
          </div>
          <textarea
            value={d.note}
            rows={1}
            aria-label="备注"
            placeholder="备注这一层的用途（只在编辑器里显示）"
            onChange={(e) => patch({ note: e.target.value }, false)}
            onBlur={commit}
            className="block w-full resize-none rounded-lg border border-input bg-white px-2.5 py-1.5 text-xs leading-relaxed outline-none placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </div>

        <Tabs value={tab} onValueChange={setTab} className="mt-4">
          <TabsList>
            <TabsTrigger value="props">属性</TabsTrigger>
            <TabsTrigger value="anim">动画</TabsTrigger>
            <TabsTrigger value="event">事件</TabsTrigger>
          </TabsList>

          <TabsContent value="props" className="pt-1">
            {thumbs.length ? (
              <div className="mb-1 flex gap-2 pt-2">
                {thumbs.map((t, i) => (
                  <div key={i} className="h-16 flex-1 overflow-hidden rounded-xl bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:12px_12px] ring-1 ring-border">
                    <img src={t} alt="" className="h-full w-full object-contain" />
                  </div>
                ))}
              </div>
            ) : null}

            <Section title="内容">
              {d.type === 'effect' ? (
                <>
                  <Row label="效果">
                    <NativeSelect value={d.fx.preset} onChange={(e) => patch({ fx: { ...d.fx, preset: e.target.value as SceneObject['fx']['preset'] } })}>
                      {Object.entries(EFFECT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </NativeSelect>
                  </Row>
                  <Row label="颜色">
                    <input type="color" value={d.fx.color} className="h-9 w-12 rounded-lg border" onChange={(e) => patch({ fx: { ...d.fx, color: e.target.value } })} />
                    <span className="text-xs text-muted-foreground">{d.fx.preset === 'confetti' ? '彩带固定为多彩' : d.fx.color}</span>
                  </Row>
                  <Row label={`数量 ${d.fx.count}`}>
                    <Slider value={[d.fx.count]} min={10} max={400} step={10} onValueChange={([v]) => patch({ fx: { ...d.fx, count: v } }, false)} onValueCommit={commit} />
                  </Row>
                  <Row label={`大小 ${d.fx.size.toFixed(1)}`}>
                    <Slider value={[d.fx.size]} min={0.2} max={4} step={0.1} onValueChange={([v]) => patch({ fx: { ...d.fx, size: v } }, false)} onValueCommit={commit} />
                  </Row>
                  <Row label={`速度 ${d.fx.speed.toFixed(1)}`}>
                    <Slider value={[d.fx.speed]} min={0.1} max={4} step={0.1} onValueChange={([v]) => patch({ fx: { ...d.fx, speed: v } }, false)} onValueCommit={commit} />
                  </Row>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">虚线框只在编辑器里显示，方便选中；手机上只看到特效本身。用「变换」里的缩放调整特效范围。</p>
                </>
              ) : d.type !== 'label' ? (
                <>
                  <Row label={OBJECT_TYPE_LABELS[d.type]}>
                    <NativeSelect value={d.asset} onChange={(e) => patch({ asset: e.target.value })}>
                      {kindAssets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </NativeSelect>
                  </Row>
                  {d.type === 'video' ? (
                    <>
                      <SwitchRow label="循环播放" checked={d.media.loop} onChange={(v) => patch({ media: { ...d.media, loop: v } })} />
                      <SwitchRow label="静音" hint="手机浏览器要求有声视频必须在游客点击后才能播放" checked={d.media.muted} onChange={(v) => patch({ media: { ...d.media, muted: v } })} />
                      <SwitchRow label="抠像（去掉纯色背景）" hint="适合绿幕视频；透明 webm 不需要开启" checked={!!d.media.chroma} onChange={(v) => patch({ media: { ...d.media, chroma: v ? '#00ff00' : '' } })} />
                      {d.media.chroma ? (
                        <Row label="背景色 / 容差">
                          <input type="color" value={d.media.chroma} className="h-9 w-12 rounded-lg border" onChange={(e) => patch({ media: { ...d.media, chroma: e.target.value } })} />
                          <Slider value={[d.media.similarity]} min={0.05} max={0.8} step={0.01} onValueChange={([v]) => patch({ media: { ...d.media, similarity: v } }, false)} onValueCommit={commit} />
                        </Row>
                      ) : null}
                    </>
                  ) : null}
                  {d.type === 'model' ? (
                    <SwitchRow label="播放模型自带动画" hint="GLB 里有动画时自动循环播放" checked={d.media.modelAnim} onChange={(v) => patch({ media: { ...d.media, modelAnim: v } })} />
                  ) : null}
                </>
              ) : (
                <>
                  {LANG_KEYS.map((k) => (
                    <Row key={k} label={LANG_NAMES[k]}>
                      <Input
                        value={d.text[k] || ''}
                        dir={k === 'ar' ? 'rtl' : 'ltr'}
                        placeholder={sp ? sp.name[k] || '用讲解名称' : '标签文字'}
                        onChange={(e) => {
                          const text = { ...d.text };
                          if (e.target.value) text[k] = e.target.value;
                          else delete text[k];
                          patch({ text }, false);
                        }}
                        onBlur={commit}
                      />
                    </Row>
                  ))}
                  <Row label="图标 / 颜色">
                    <Input value={d.icon} placeholder={sp?.icon || '📍'} className="w-16" onChange={(e) => patch({ icon: e.target.value }, false)} onBlur={commit} />
                    <input type="color" value={d.color || sp?.color || '#1f6bff'} className="h-9 w-12 rounded-lg border" onChange={(e) => patch({ color: e.target.value })} />
                  </Row>
                </>
              )}
            </Section>
            <div className="my-2 border-t" />
            <Section title="变换" className="pb-0"><span className="sr-only">变换</span></Section>

            <TransformRow title="位置" unit="海报宽 = 1" onReset={() => patch({ position: [0, 0, d.type === 'model' || d.type === 'effect' ? 0 : 0.1] })}>
              <Vec3Input value={d.position} onChange={setVec('position')} onCommit={commit} />
            </TransformRow>
            <TransformRow title="旋转" unit="度" onReset={() => patch({ rotation: [0, 0, 0] })}>
              <Vec3Input value={d.rotation} onChange={setVec('rotation')} onCommit={commit} step={5} />
            </TransformRow>
            <TransformRow
              title="缩放"
              unit={lockScale ? '等比' : '自由'}
              onReset={() => patch({ scale: [0.3, 0.3, 0.3] })}
              extra={
                <button
                  aria-label={lockScale ? '取消等比缩放' : '等比缩放'}
                  title={lockScale ? '已锁定等比，点击解锁' : '点击锁定等比'}
                  aria-pressed={lockScale}
                  onClick={() => st().set({ lockScale: !lockScale })}
                  className={cn('grid size-6 place-items-center rounded-md transition', lockScale ? 'bg-primary text-white' : 'text-slate-400 hover:bg-muted hover:text-foreground')}
                >
                  {lockScale ? <Link2 className="size-3.5" /> : <Unlink2 className="size-3.5" />}
                </button>
              }
            >
              <Vec3Input value={d.scale} onChange={setVec('scale')} onCommit={commit} />
            </TransformRow>
            <div className="mt-2 border-t pt-3">
              <div className="mb-2 text-xs font-semibold text-slate-700">快速摆放</div>
              <div className="grid grid-cols-4 gap-1.5 pb-3">
                {[
                  { label: '平放', icon: RectangleHorizontal, run: () => patch({ rotation: [0, 0, d.rotation[2]], position: [d.position[0], d.position[1], 0.01] }) },
                  { label: '立起', icon: RectangleVertical, run: () => patch({ rotation: [90, 0, d.rotation[1]], position: [d.position[0], d.position[1], r3((d.scale[1] * asp) / 2)] }) },
                  { label: '贴海报', icon: ArrowDownToLine, run: () => patch({ position: [d.position[0], d.position[1], Math.abs(Math.abs(d.rotation[0]) - 90) < 30 ? r3((d.scale[1] * asp) / 2) : 0.01] }) },
                  { label: '回中心', icon: Crosshair, run: () => patch({ position: [0, 0, d.position[2]] }) },
                ].map((b) => (
                  <button key={b.label} onClick={b.run} className="flex h-14 flex-col items-center justify-center gap-1 rounded-xl border border-input bg-white text-[11px] text-slate-600 transition hover:border-primary hover:text-primary">
                    <b.icon className="size-4 stroke-[1.75]" />
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="my-2 border-t" />
            <Section title="显示">
              <Row label={`不透明 ${Math.round(d.opacity * 100)}%`}>
                <Slider value={[d.opacity]} min={0} max={1} step={0.05} onValueChange={([v]) => patch({ opacity: v }, false)} onValueCommit={commit} />
              </Row>
              <SwitchRow label="识别成功后立即显示" hint="关闭后初始隐藏，需要其他物体的事件把它显示出来" checked={d.visible} onChange={(v) => patch({ visible: v })} />
              <SwitchRow label="始终朝向镜头" hint="开启后旋转设置不生效" checked={d.billboard} onChange={(v) => patch({ billboard: v })} />
              <SwitchRow label="加入手机端导航" hint="手机页右侧会出现它的快捷按钮，点了等于点这个物体" checked={d.list} onChange={(v) => patch({ list: v })} />
            </Section>
          </TabsContent>

          <TabsContent value="anim">
            <Section title="出场动画" extra={<Button size="sm" variant="soft" onClick={() => st().set({ playing: true })}><Play />预览</Button>}>
              <Row label="方式">
                <NativeSelect value={d.anim.enter} onChange={(e) => patch({ anim: { ...d.anim, enter: e.target.value as EnterType } })}>
                  {Object.entries(ENTER_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </NativeSelect>
              </Row>
              <Row label="延迟 / 时长">
                <NumberInput value={d.anim.delay} step={0.1} min={0} onChange={(v) => patch({ anim: { ...d.anim, delay: v } }, false)} onCommit={commit} />
                <NumberInput value={d.anim.duration} step={0.1} min={0.1} onChange={(v) => patch({ anim: { ...d.anim, duration: v } }, false)} onCommit={commit} />
              </Row>
            </Section>
            <Section title="循环动画">
              <Row label="效果">
                <NativeSelect value={d.anim.loop} onChange={(e) => patch({ anim: { ...d.anim, loop: e.target.value as LoopType } })}>
                  {Object.entries(LOOP_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </NativeSelect>
              </Row>
              <Row label="速度 / 幅度">
                <NumberInput value={d.anim.speed} step={0.1} min={0.1} onChange={(v) => patch({ anim: { ...d.anim, speed: v } }, false)} onCommit={commit} />
                <NumberInput value={d.anim.amp} step={0.1} min={0} onChange={(v) => patch({ anim: { ...d.anim, amp: v } }, false)} onCommit={commit} />
              </Row>
            </Section>
            <KeyframeEditor d={d} />
          </TabsContent>

          <TabsContent value="event">
            <Section title="触发条件">
              <div className="flex items-center gap-2 rounded-xl border border-input bg-white px-3 py-2 text-xs text-slate-700">
                <MousePointerClick className="size-4 stroke-[1.75] text-slate-500" />游客点击这个物体时
              </div>
            </Section>
            <Section title="执行动作">
              <Row label="动作">
                <NativeSelect value={d.click.action} onChange={(e) => patch({ click: { ...d.click, action: e.target.value as ActionType } })}>
                  {Object.entries(ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </NativeSelect>
              </Row>
              {d.click.action === 'card' ? (
                <Row label="卡片内容">
                  <NativeSelect value={d.click.card} onChange={(e) => patch({ click: { ...d.click, card: e.target.value } })}>
                    <option value="">自动截取识别图上这一块</option>
                    {imageAssets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </NativeSelect>
                </Row>
              ) : null}
              {d.click.action === 'sound' ? (
                <Row label="音效">
                  <NativeSelect value={d.click.sound} onChange={(e) => patch({ click: { ...d.click, sound: e.target.value } })}>
                    <option value="">{audioAssets.length ? '（请选择）' : '先在素材里上传音频'}</option>
                    {audioAssets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </NativeSelect>
                </Row>
              ) : null}
              {d.click.action !== 'none' ? (
                <Row label="同时播放">
                  <NativeSelect value={d.click.spot} onChange={(e) => patch({ click: { ...d.click, spot: e.target.value } })}>
                    <option value="">不播放讲解</option>
                    {scene.narration.spots.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.name.zh}</option>)}
                  </NativeSelect>
                </Row>
              ) : null}
              {['show', 'hide', 'toggle'].includes(d.click.action) ? (
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border p-2">
                  {others.map((o) => (
                    <label key={o.id} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={d.click.targets.includes(o.id)}
                        onChange={(e) => {
                          const s = new Set(d.click.targets);
                          if (e.target.checked) s.add(o.id);
                          else s.delete(o.id);
                          patch({ click: { ...d.click, targets: [...s] } });
                        }}
                      />
                      <span className="truncate">{o.name}</span>
                      {!o.visible ? <span className="text-[10px] text-amber-600">初始隐藏</span> : null}
                    </label>
                  ))}
                </div>
              ) : null}
              {d.click.action === 'link' ? (
                <Row label="链接">
                  <Input value={d.click.url} placeholder="https://" onChange={(e) => patch({ click: { ...d.click, url: e.target.value } }, false)} onBlur={commit} />
                </Row>
              ) : null}
            </Section>
          </TabsContent>
        </Tabs>
      </div>
      <div className="flex items-center gap-2 border-t px-5 py-4">
        <Button className="flex-1" onClick={() => onPreview(d)}>
          <Play />
          预览事件
        </Button>
        <Button variant="secondary" size="icon" aria-label="复制" onClick={() => st().duplicateObject(d.id)}><Copy /></Button>
        <Button variant="destructive" size="icon" aria-label="删除" onClick={() => st().removeObject(d.id)}><Trash2 /></Button>
      </div>
    </>
  );
}

function SceneInspector() {
  const scene = useEditorStore((s) => s.scene)!;
  const st = useEditorStore.getState;
  const fileRef = useRef<HTMLInputElement>(null);
  const clicks = scene.objects.filter((o) => o.click.action !== 'none').length;
  function exportScene() {
    const blob = new Blob([JSON.stringify(scene, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${scene.slug}.scene.json`;
    a.click();
  }
  async function importScene(f?: File) {
    if (!f) return;
    try {
      const d = normalizeScene(JSON.parse(await f.text()));
      const cur = st().scene!;
      st().load({ ...d, id: cur.id, slug: cur.slug, status: cur.status, publishedVersion: cur.publishedVersion, publishedAt: cur.publishedAt });
      useEditorStore.setState((s) => ({ rev: s.rev + 1 }));
      toast.success('已导入场景，会自动保存');
    } catch (e) {
      toast.error('文件格式不对');
    }
  }
  return (
    <>
      <Header icon="🗺️" title="场景设置" sub="在画面或图层里点一个物体即可编辑它" />
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        <div className="grid grid-cols-3 gap-2">
          {[
            ['物体', scene.objects.length],
            ['可点击', clicks],
            ['讲解', scene.narration.spots.length],
          ].map(([k, v]) => (
            <div key={String(k)} className="rounded-2xl bg-muted/70 p-3">
              <div className="text-[11px] text-muted-foreground">{k}</div>
              <div className="text-xl font-bold tabular-nums">{v}</div>
            </div>
          ))}
        </div>
        <Section title="基本信息">
          <Row label="名称"><Input value={scene.settings.name} onChange={(e) => st().patchSettings({ name: e.target.value })} /></Row>
          <Row label="海报宽度">
            <NumberInput value={scene.settings.printWidth} step={0.05} min={0.1} onChange={(v) => st().patchSettings({ printWidth: Math.max(0.05, v) })} />
            <span className="text-xs text-muted-foreground">米</span>
          </Row>
          <Row label="开场讲解">
            <NativeSelect value={scene.narration.intro} onChange={(e) => st().setIntro(e.target.value)}>
              <option value="">（不播放）</option>
              {scene.narration.spots.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.name.zh}</option>)}
            </NativeSelect>
          </Row>
        </Section>
        <ExperienceSettings />
        <Section title="场景文件">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="sm" onClick={exportScene}><Download />导出 JSON</Button>
            <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}><FileUp />导入 JSON</Button>
          </div>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { importScene(e.target.files?.[0]); e.target.value = ''; }} />
        </Section>
        <div className="rounded-2xl bg-brand-50 p-3 text-[11.5px] leading-relaxed text-brand-700">
          快捷键：W 移动 · E 旋转 · R 缩放 · F 聚焦 · Delete 删除 · Ctrl+D 复制 · Ctrl+Z / Ctrl+Y 撤销重做 · 空格 播放预览
        </div>
      </div>
    </>
  );
}

function SpotEditor() {
  const scene = useEditorStore((s) => s.scene)!;
  const id = useEditorStore((s) => s.selectedSpotId);
  const st = useEditorStore.getState;
  const s = scene.narration.spots.find((p) => p.id === id) || scene.narration.spots[0];
  if (!s) return <SceneInspector />;
  const used = scene.objects.filter((o) => o.click.spot === s.id).map((o) => o.name);
  const speak = (k: (typeof LANG_KEYS)[number]) => {
    const ss = window.speechSynthesis;
    if (!ss) return toast('这个浏览器不支持朗读');
    ss.cancel();
    const u = new SpeechSynthesisUtterance(s.text[k] || '');
    u.lang = TTS_TAGS[k];
    const v = ss.getVoices().find((x) => x.lang.toLowerCase().startsWith(k));
    if (v) u.voice = v;
    else toast(`这台电脑没有${LANG_NAMES[k]}朗读声音，手机上可能有`);
    ss.speak(u);
  };
  return (
    <>
      <Header icon={s.icon} title={s.name.zh || '讲解'} sub={`编号 ${s.id}${s.id === scene.narration.intro ? ' · 开场讲解' : ''}`} />
      <div className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pb-5">
        <div className="flex items-center gap-2">
          <Input value={s.icon} className="w-16" onChange={(e) => st().patchSpot(s.id, { icon: e.target.value }, false)} onBlur={() => st().commit()} />
          <input type="color" value={s.color} className="h-9 w-12 rounded-lg border" onChange={(e) => st().patchSpot(s.id, { color: e.target.value })} />
          <span className="truncate text-[11px] text-muted-foreground">{used.length ? '使用它的物体：' + used.join('、') : '还没有物体使用这段讲解'}</span>
        </div>
        {LANG_KEYS.map((k) => (
          <div key={k} className="rounded-2xl border p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold">{LANG_NAMES[k]}</span>
              <Button size="sm" variant="ghost" onClick={() => speak(k)}><Volume2 />试听</Button>
            </div>
            <Input
              value={s.name[k] || ''}
              dir={k === 'ar' ? 'rtl' : 'ltr'}
              placeholder="名称"
              onChange={(e) => st().patchSpot(s.id, { name: { ...s.name, [k]: e.target.value } }, false)}
              onBlur={() => st().commit()}
            />
            <Textarea
              className="mt-2"
              rows={4}
              value={s.text[k] || ''}
              dir={k === 'ar' ? 'rtl' : 'ltr'}
              placeholder="讲解内容"
              onChange={(e) => st().patchSpot(s.id, { text: { ...s.text, [k]: e.target.value } }, false)}
              onBlur={() => st().commit()}
            />
          </div>
        ))}
        <Button variant="destructive" className="w-full" onClick={() => { if (confirm(`删除讲解「${s.name.zh}」？`)) st().removeSpot(s.id); }}>
          <RotateCcw />
          删除这段讲解
        </Button>
      </div>
    </>
  );
}

export function Inspector({ onPreview }: { onPreview: (d: SceneObject) => void }) {
  const obj = useEditorStore(selectedObject);
  const tab = useEditorStore((s) => s.leftTab);
  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-3xl shadow-soft ring-1 ring-white">
      {obj ? <ObjectInspector key={obj.id} d={obj} onPreview={onPreview} /> : tab === 'narration' ? <SpotEditor /> : <SceneInspector />}
    </div>
  );
}
