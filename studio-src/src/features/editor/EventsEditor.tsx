/* 事件列表：当……时 → 等几秒 → 做什么。一个物体可以挂多条 */
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { useEditorStore } from '@/stores/editor';
import { newId } from '@/features/scene/normalize';
import { ACTION_LABELS, TRIGGER_LABELS } from '@/features/scene/constants';
import type { ActionType, EventTrigger, ObjectClick, SceneEvent, SceneObject } from '@/types/scene';
import { NumberInput, Row, Section } from './fields';
import { useScenes } from '@/hooks/api';
import { clickEffect } from './describe';

const EMPTY: ObjectClick = { action: 'highlight', card: '', spot: '', targets: [], url: '', sound: '', widget: { title: '', options: [], answer: -1, seconds: 10, fields: [], done: '' }, goto: '' };
const AUTO_ACTIONS: ActionType[] = ['card', 'narrate', 'show', 'hide', 'toggle', 'highlight', 'replay', 'sound', 'stop', 'link', 'quiz', 'form', 'countdown', 'goto'];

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
      {act.action === 'quiz' || act.action === 'form' || act.action === 'countdown' ? (
        <WidgetFields act={act} onChange={onChange} onCommit={onCommit} />
      ) : null}
      {act.action === 'goto' ? <GotoField act={act} onChange={onChange} /> : null}
      {act.action !== 'none' && act.action !== 'stop' && act.action !== 'goto' ? (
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

function WidgetFields({ act, onChange, onCommit }: { act: ObjectClick; onChange: (a: ObjectClick, commit?: boolean) => void; onCommit: () => void }) {
  const w = act.widget;
  const set = (p: Partial<ObjectClick['widget']>, commit = false) => onChange({ ...act, widget: { ...w, ...p } }, commit);
  const lines = (v: string[]) => v.join('\n');
  const split = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6);
  return (
    <div className="space-y-2 rounded-xl bg-muted/50 p-2.5">
      <Row label={act.action === 'countdown' ? '提示文字' : '标题'}>
        <Input value={w.title} placeholder={act.action === 'quiz' ? '例如：这座牌坊建于哪个朝代？' : act.action === 'form' ? '例如：留下联系方式领取纪念品' : '例如：限时挑战'} onChange={(e) => set({ title: e.target.value })} onBlur={onCommit} />
      </Row>
      {act.action === 'quiz' ? (
        <>
          <div className="text-[11px] text-muted-foreground">选项（一行一个，最多 6 个）</div>
          <textarea rows={4} defaultValue={lines(w.options)} onBlur={(e) => set({ options: split(e.target.value) }, true)} className="w-full rounded-lg border border-input bg-white px-2.5 py-2 text-xs outline-none focus:border-primary" placeholder={'明代\n清代\n民国'} />
          <Row label="正确答案">
            <NativeSelect value={String(w.answer)} onChange={(e) => set({ answer: Number(e.target.value) }, true)}>
              <option value="-1">不设标准答案（投票）</option>
              {w.options.map((o, i) => <option key={i} value={i}>{o}</option>)}
            </NativeSelect>
          </Row>
        </>
      ) : null}
      {act.action === 'form' ? (
        <>
          <div className="text-[11px] text-muted-foreground">填写项（一行一个，最多 6 个）</div>
          <textarea rows={3} defaultValue={lines(w.fields.length ? w.fields : ['姓名', '手机号'])} onBlur={(e) => set({ fields: split(e.target.value) }, true)} className="w-full rounded-lg border border-input bg-white px-2.5 py-2 text-xs outline-none focus:border-primary" />
          <p className="text-[11px] leading-relaxed text-amber-700">纯网页版没有服务器，提交的内容只保存在游客自己的手机里；接入后端后才能统一收集。</p>
        </>
      ) : null}
      {act.action === 'countdown' ? (
        <Row label="秒数">
          <NumberInput value={w.seconds} step={1} min={1} onChange={(v) => set({ seconds: Math.max(1, Math.round(v)) })} onCommit={onCommit} />
        </Row>
      ) : null}
      <Row label="完成后">
        <Input value={w.done} placeholder={act.action === 'quiz' ? '答对了！' : act.action === 'form' ? '提交成功，谢谢参与' : '时间到！'} onChange={(e) => set({ done: e.target.value })} onBlur={onCommit} />
      </Row>
      {act.action === 'countdown' ? <p className="text-[11px] text-muted-foreground">倒计时结束时会触发这个物体的「动画 / 视频播放结束时」事件，可以接着做下一步。</p> : null}
    </div>
  );
}

function GotoField({ act, onChange }: { act: ObjectClick; onChange: (a: ObjectClick, commit?: boolean) => void }) {
  const scene = useEditorStore((s) => s.scene)!;
  const list = (useScenes().data || []).filter((w) => w.id !== scene.id);
  const same = list.filter((w) => (w.project || '') === (scene.settings.project || ''));
  const rest = list.filter((w) => (w.project || '') !== (scene.settings.project || ''));
  return (
    <>
      <Row label="目标场景">
        <NativeSelect value={act.goto} onChange={(e) => onChange({ ...act, goto: e.target.value })}>
          <option value="">（请选择）</option>
          {same.length ? <optgroup label="同一个项目">{same.map((w) => <option key={w.id} value={w.slug}>{w.name}</option>)}</optgroup> : null}
          {rest.length ? <optgroup label="其他场景">{rest.map((w) => <option key={w.id} value={w.slug}>{w.name}</option>)}</optgroup> : null}
        </NativeSelect>
      </Row>
      <p className="text-[11px] leading-relaxed text-muted-foreground">目标场景也要发布，手机上才能跳过去。跳转后会用悬浮模式打开，不需要再扫一张海报。</p>
    </>
  );
}
