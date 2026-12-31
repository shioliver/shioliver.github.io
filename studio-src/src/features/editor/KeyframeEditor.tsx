/* 关键帧动画：第 0 秒是物体本身的位置，之后每个关键帧是“第几秒移动到哪里” */
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEditorStore } from '@/stores/editor';
import type { Keyframe, SceneObject, Vec3 } from '@/types/scene';
import { NumberInput, Row, Section, SwitchRow, Vec3Input } from './fields';

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function KeyframeEditor({ d }: { d: SceneObject }) {
  const st = useEditorStore.getState;
  const set = (keyframes: Keyframe[], commit = true) => st().patchObject(d.id, { keyframes: [...keyframes].sort((a, b) => a.t - b.t) }, commit);
  const add = () => {
    const last = d.keyframes[d.keyframes.length - 1];
    const from = last || { t: 0, position: d.position, rotation: d.rotation, scale: d.scale };
    set([
      ...d.keyframes,
      { t: Math.round((from.t + 1) * 10) / 10, position: [r3(from.position[0] + 0.1), from.position[1], from.position[2]], rotation: [...from.rotation] as Vec3, scale: [...from.scale] as Vec3 },
    ]);
  };
  const patchKf = (i: number, p: Partial<Keyframe>, commit = false) => set(d.keyframes.map((k, j) => (j === i ? { ...k, ...p } : k)), commit);
  return (
    <Section title="关键帧动画" extra={<Button size="sm" variant="soft" onClick={add}><Plus />添加</Button>}>
      {!d.keyframes.length ? (
        <p className="rounded-2xl bg-muted/60 p-3 text-[11.5px] leading-relaxed text-muted-foreground">
          第 0 秒就是物体现在的位置。添加关键帧后，填写“第几秒移动到哪里”，物体会平滑地移动、旋转、缩放过去。也可以让 Agent 帮你设置，例如“让它 2 秒内飞到右上角”。
        </p>
      ) : (
        <>
          {d.keyframes.map((k, i) => (
            <div key={i} className="space-y-2 rounded-2xl border p-3">
              <Row label={`第 ${i + 1} 帧（秒）`}>
                <NumberInput value={k.t} step={0.1} min={0.05} onChange={(v) => patchKf(i, { t: Math.max(0.05, v) })} onCommit={() => st().commit()} />
                <Button size="iconSm" variant="ghost" aria-label="删除关键帧" onClick={() => set(d.keyframes.filter((_, j) => j !== i))}><Trash2 /></Button>
              </Row>
              <Row label="位置"><Vec3Input value={k.position} onChange={(ax, v) => { const n = [...k.position] as Vec3; n[ax] = v; patchKf(i, { position: n }); }} onCommit={() => st().commit()} /></Row>
              <Row label="旋转"><Vec3Input value={k.rotation} step={5} onChange={(ax, v) => { const n = [...k.rotation] as Vec3; n[ax] = v; patchKf(i, { rotation: n }); }} onCommit={() => st().commit()} /></Row>
              <Row label="缩放"><Vec3Input value={k.scale} onChange={(ax, v) => { const n = [...k.scale] as Vec3; n[ax] = v; patchKf(i, { scale: n }); }} onCommit={() => st().commit()} /></Row>
              <Button size="sm" variant="ghost" onClick={() => patchKf(i, { position: [...d.position] as Vec3, rotation: [...d.rotation] as Vec3, scale: [...d.scale] as Vec3 }, true)}>用物体当前位置填入</Button>
            </div>
          ))}
          <SwitchRow label="循环播放" hint="关闭后播完停在最后一帧" checked={d.kfLoop} onChange={(v) => st().patchObject(d.id, { kfLoop: v })} />
        </>
      )}
    </Section>
  );
}
