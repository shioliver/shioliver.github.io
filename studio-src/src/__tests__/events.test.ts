import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRuntime } from '@/features/scene/runtime';
import type { SceneObject } from '@/types/scene';
import { makeScene } from './helpers';

type Call = { id: string; action: string; auto: boolean };
function setup(objects: Record<string, unknown>[]) {
  const calls: Call[] = [];
  const scene = makeScene(objects);
  const rt = createRuntime(scene, { mode: 'play', onAction: (d: SceneObject, _at, auto) => calls.push({ id: d.id, action: d.click.action, auto: !!auto }) });
  return { rt, calls, scene };
}

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => vi.useRealTimers());

describe('事件系统', () => {
  it('识别成功时：立即执行', () => {
    const { rt, calls } = setup([{ id: 'a', events: [{ on: 'found', do: { action: 'card' } }] }]);
    rt.start();
    vi.advanceTimersByTime(0);
    expect(calls).toEqual([{ id: 'a', action: 'card', auto: true }]);
  });
  it('识别成功后延时 3 秒：2.9 秒时还没执行，3 秒时执行', () => {
    const { rt, calls } = setup([{ id: 'a', events: [{ on: 'delay', after: 3, do: { action: 'card' } }] }]);
    rt.start();
    vi.advanceTimersByTime(2900);
    expect(calls.length).toBe(0);
    vi.advanceTimersByTime(200);
    expect(calls.length).toBe(1);
  });
  it('点击时：先执行主动作，再执行追加动作（显示隐藏物体）', () => {
    const { rt, calls, scene } = setup([
      { id: 'a', click: { action: 'card' }, events: [{ on: 'click', do: { action: 'show', targets: ['b'] } }] },
      { id: 'b', visible: false },
    ]);
    rt.start();
    expect(rt.itemOf('b')!.shown).toBe(false);
    rt.trigger(scene.objects[0]);
    vi.advanceTimersByTime(0);
    expect(calls.map((c) => c.action)).toEqual(['card', 'show']);
    expect(rt.itemOf('b')!.shown).toBe(true);
  });
  it('点击另一个物体不会触发它的点击事件', () => {
    const { rt, calls, scene } = setup([
      { id: 'a', events: [{ on: 'click', do: { action: 'highlight' } }] },
      { id: 'b', click: { action: 'link', url: 'https://x' } },
    ]);
    rt.start();
    rt.trigger(scene.objects[1]);
    vi.advanceTimersByTime(0);
    expect(calls.map((c) => c.id)).toEqual(['b']);
  });
  it('出场动画结束时：只触发一次', () => {
    const { rt, calls } = setup([{ id: 'a', anim: { enter: 'fade', duration: 0.5, delay: 0 }, events: [{ on: 'animEnd', do: { action: 'highlight', targets: ['b'] } }] }, { id: 'b' }]);
    rt.start();
    const t = performance.now();
    rt.update(t + 200);
    vi.advanceTimersByTime(0);
    expect(calls.length).toBe(0);
    rt.update(t + 800);
    rt.update(t + 1500);
    vi.advanceTimersByTime(0);
    expect(calls.length).toBe(1);
    expect(rt.itemOf('b')!.pulseUntil).toBeGreaterThan(0);
  });
  it('讲解结束时：指定讲解只在那段讲完时触发', () => {
    const { rt, calls } = setup([{ id: 'a', events: [{ on: 'narrEnd', when: 'intro', do: { action: 'highlight' } }] }]);
    rt.start();
    rt.fire('narrEnd', { spot: 'sp1' });
    vi.advanceTimersByTime(0);
    expect(calls.length).toBe(0);
    rt.fire('narrEnd', { spot: 'intro' });
    vi.advanceTimersByTime(0);
    expect(calls.length).toBe(1);
  });
  it('讲解结束时：不指定讲解则任意一段都触发', () => {
    const { rt, calls } = setup([{ id: 'a', events: [{ on: 'narrEnd', do: { action: 'highlight' } }] }]);
    rt.start();
    rt.fire('narrEnd', { spot: 'sp1' });
    vi.advanceTimersByTime(0);
    expect(calls.length).toBe(1);
  });
  it('识别图离开画面时：停止讲解', () => {
    const { rt, calls } = setup([{ id: 'a', events: [{ on: 'lost', do: { action: 'stop' } }] }]);
    rt.start();
    rt.fire('lost');
    vi.advanceTimersByTime(0);
    expect(calls).toEqual([{ id: 'a', action: 'stop', auto: true }]);
  });
  it('停止播放后，还没到时间的延时事件会被取消', () => {
    const { rt, calls } = setup([{ id: 'a', events: [{ on: 'delay', after: 2, do: { action: 'card' } }] }]);
    rt.start();
    rt.stop();
    vi.advanceTimersByTime(3000);
    expect(calls.length).toBe(0);
  });
  it('一个物体挂多个事件，各自按延迟执行', () => {
    const { rt, calls } = setup([{ id: 'a', events: [
      { on: 'found', do: { action: 'highlight' } },
      { on: 'delay', after: 1, do: { action: 'card' } },
      { on: 'found', after: 2, do: { action: 'sound' } },
    ] }]);
    rt.start();
    vi.advanceTimersByTime(2100);
    expect(calls.map((c) => c.action)).toEqual(['highlight', 'card', 'sound']);
  });
  it('重新播放：把物体重新显示并重置出场', () => {
    const { rt } = setup([{ id: 'a', events: [{ on: 'found', do: { action: 'replay' } }] }]);
    rt.start();
    vi.advanceTimersByTime(0);
    rt.setShown('a', false);
    expect(rt.itemOf('a')!.shown).toBe(false);
    rt.fire('found');
    vi.advanceTimersByTime(0);
    expect(rt.itemOf('a')!.shown).toBe(true);
  });
  it('游客手势：缩放限制在 0.3~4 倍', () => {
    const { rt } = setup([{ id: 'a', media: { gesture: true } }]);
    rt.start();
    rt.gesture('a', 0.5, 100);
    expect(rt.itemOf('a')!.gScale).toBe(4);
    expect(rt.itemOf('a')!.gRot).toBeCloseTo(0.5);
    rt.gesture('a', 0, 0.001);
    expect(rt.itemOf('a')!.gScale).toBe(0.3);
  });
});
