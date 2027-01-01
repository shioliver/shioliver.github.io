/* 事件列表：当……时 → 等几秒 → 做什么。一个物体可以挂多条 */
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { useEditorStore } from '@/stores/editor';
import { newId } from '@/features/scene/normalize';
import { ACTION_LABELS, TRIGGER_LABELS } from '@/features/scene/constants';
import type { ActionType, EventTrigger, ObjectClick, SceneEvent, SceneObject } from '@/types/scene';
import { NumberInput, Row, Section } from './fields';
import { clickEffect } from './describe';

const EMPTY: ObjectClick = { action: 'highlight', card: '', spot: '', targets: [], url: '', sound: '' };
const AUTO_ACTIONS: ActionType[] = ['card', 'narrate', 'show', 'hide', 'toggle', 'highlight', 'replay', 'sound', 'stop', 'link'];

/** 一个动作的参数（事件和点击主动作共用） */
export function ActionFields({ d, act, onChange, onCommit, allowNone = false }: { d: SceneObject; act: ObjectClick; onChange: (a: ObjectClick, commit?: boolean) => void; onCommit: () => void; allowNone?: boolean }) {
  const scene = useEditorStore((s) => s.scene)!;
  const others = scene.objects.filter((o) => o.id !== d.id);
  const images = Object.values(scene.assets).filter((a) => !a.kind || a.kind === 'image' || a.kind === 'gif');
  const audio = Object.values(scene.assets).filter((a) => a.kind === 'audio');
  const list = allowNone ? (['none', ...AUTO_ACTIONS] as ActionType[]) : AUTO_ACTIONS;
  const needTargets = ['show', 'hide', 'toggle', 'highlight', 'replay'].includes(act.action);
  return (
    <>
      <Row label="动作">
        <NativeSelect value={act.action} onChange={(e) => onChange({ ...act, action: e.target.value as ActionType })}>
          {list.map((k) => <option key={k} value={k}>{ACTION_LABELS[k]}</option>)}
        </NativeSelect>
      </Row>
      {act.action === 'card' ? (
        <Row label="卡片内容">
          <NativeSelect value={act.card} onChange={(e) => onChange({ ...act, card: e.target.value })}>
            <option value="">自动截取识别图上这一块</option>
            {images.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </NativeSelect>
        </Row>
      ) : null}
      {act.action === 'sound' ? (
        <Row label="音效">
          <NativeSelect value={act.sound} onChange={(e) => onChange({ ...act, sound: e.target.value })}>
            <option value="">{audio.length ? '（请选择）' : '先在素材里上传音频'}</option>
            {audio.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </NativeSelect>
        </Row>
      ) : null}
      {act.action === 'link' ? (
        <Row label="链接">
          <Input value={act.url} placeholder="https://" onChange={(e) => onChange({ ...act, url: e.target.value }, false)} onBlur={onCommit} />
        </Row>
      ) : null}
      {act.action !== 'none' && act.action !== 'stop' ? (
        <Row label={act.action === 'narrate' ? '讲解' : '同时播放'}>
          <NativeSelect value={act.spot} onChange={(e) => onChange({ ...act, spot: e.target.value })}>
            <option value="">{act.action === 'narrate' ? '（请选择）' : '不播放讲解'}</option>
            {scene.narration.spots.map((s) => <option key={s.id} value={s.id}>{s.name.zh || s.id}</option>)}
          </NativeSelect>
        </Row>
      ) : null}
      {needTargets ? (
        <div className="space-y-1">
          <div className="text-[11px] text-muted-foreground">{act.action === 'highlight' || act.action === 'replay' ? '作用于（不选 = 自己）' : '目标物体'}</div>
          <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border p-2">
            {others.map((o) => (
              <label key={o.id} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={act.targets.includes(o.id)}
                  onChange={(e) => {
                    const set = new Set(act.targets);
                    if (e.target.checked) set.add(o.id);
                    else set.delete(o.id);
                    onChange({ ...act, targets: [...set] });
                  }}
                />
                <span className="truncate">{o.name}</span>
                {!o.visible ? <span className="text-[10px] text-amber-600">初始隐藏</span> : null}
              </label>
            ))}
            {!others.length ? <p className="text-[11px] text-muted-foreground">场景里还没有其他物体</p> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

export function EventsEditor({ d }: { d: SceneObject }) {
  const scene = useEditorStore((s) => s.scene)!;
  const st = useEditorStore.getState;
  const set = (events: SceneEvent[], commit = true) => st().patchObject(d.id, { events }, commit);
  const patchEv = (i: number, p: Partial<SceneEvent>, commit = true) => set(d.events.map((e, j) => (j === i ? { ...e, ...p } : e)), commit);
  const add = (on: EventTrigger) => set([...d.events, { id: newId('ev'), on, after: on === 'delay' ? 2 : 0, when: '', do: { ...EMPTY } }]);
  const move = (i: number, k: number) => {
    const a = [...d.events];
    const j = i + k;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    set(a);
  };
  return (
    <Section title="自动事件" extra={
      <NativeSelect value="" aria-label="添加事件" onChange={(e) => { if (e.target.value) add(e.target.value as EventTrigger); e.target.value = ''; }} className="h-8 w-32 text-xs">
        <option value="">+ 添加事件</option>
        {(Object.keys(TRIGGER_LABELS) as EventTrigger[]).map((k) => <option key={k} value={k}>{TRIGGER_LABELS[k]}</option>)}
      </NativeSelect>
    }>
      {!d.events.length ? (
        <p className="rounded-xl bg-muted/60 p-3 text-[11.5px] leading-relaxed text-muted-foreground">
          不用游客点击，也能按条件自动执行：识别成功时、延时几秒后、动画或视频播完时、某段讲解结束时、识别图离开画面时。一个物体可以添加多条。
        </p>
      ) : null}
      {d.events.map((e, i) => (
        <div key={e.id} className="space-y-2 rounded-2xl border border-input bg-white p-3">
          <div className="flex items-center gap-1">
            <span className="grid size-5 shrink-0 place-items-center rounded-md bg-primary text-[10px] font-bold text-white">{i + 1}</span>
            <NativeSelect value={e.on} aria-label="触发条件" onChange={(ev) => patchEv(i, { on: ev.target.value as EventTrigger })} className="h-8 flex-1 text-xs">
              {(Object.keys(TRIGGER_LABELS) as EventTrigger[]).map((k) => <option key={k} value={k}>{TRIGGER_LABELS[k]}</option>)}
            </NativeSelect>
            <Button size="iconSm" variant="ghost" aria-label="上移" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
            <Button size="iconSm" variant="ghost" aria-label="下移" disabled={i === d.events.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
            <Button size="iconSm" variant="ghost" aria-label="删除事件" onClick={() => set(d.events.filter((_, j) => j !== i))}><Trash2 /></Button>
          </div>
          {e.on === 'narrEnd' ? (
            <Row label="哪段讲解">
              <NativeSelect value={e.when} onChange={(ev) => patchEv(i, { when: ev.target.value })}>
                <option value="">任意一段讲完</option>
                {scene.narration.spots.map((s) => <option key={s.id} value={s.id}>{s.name.zh || s.id}</option>)}
              </NativeSelect>
            </Row>
          ) : null}
          <Row label={e.on === 'delay' ? '延时（秒）' : '再等（秒）'}>
            <NumberInput value={e.after} step={0.5} min={0} onChange={(v) => patchEv(i, { after: Math.max(0, v) }, false)} onCommit={() => st().commit()} />
          </Row>
          <ActionFields d={d} act={e.do} onChange={(a, c = true) => patchEv(i, { do: a }, c)} onCommit={() => st().commit()} />
          <p className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600">
            {TRIGGER_LABELS[e.on].replace('（追加动作）', '')}{e.after ? `，${e.after} 秒后` : ''} → {clickEffect(scene, { ...d, click: e.do }) || ACTION_LABELS[e.do.action]}
          </p>
        </div>
      ))}
    </Section>
  );
}
