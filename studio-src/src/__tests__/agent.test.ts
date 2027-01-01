import { describe, expect, it } from 'vitest';
import { runTool } from '@/features/agent/editAgent';
import { makeScene } from './helpers';

describe('对话编辑 Agent 的工具', () => {
  it('set_events：设置延时事件，并能按名称找到目标物体', () => {
    const s = makeScene([{ id: 'a', name: '村史馆' }, { id: 'b', name: '彩蛋' }]);
    const out = runTool(s, 'set_events', { object: '村史馆', events: [{ on: 'delay', after: 2, action: 'show', targets: ['彩蛋'] }] });
    expect(out).toContain('1 个自动事件');
    const e = s.objects[0].events[0];
    expect(e.on).toBe('delay');
    expect(e.after).toBe(2);
    expect(e.do.targets).toEqual(['b']);
    expect(e.do.widget).toBeDefined();
  });
  it('set_events：空数组清除事件', () => {
    const s = makeScene([{ id: 'a', name: 'A', events: [{ on: 'found', do: { action: 'highlight' } }] }]);
    runTool(s, 'set_events', { object: 'A', events: [] });
    expect(s.objects[0].events).toEqual([]);
  });
  it('update_object：改位置和写备注', () => {
    const s = makeScene([{ id: 'a', name: 'A' }]);
    runTool(s, 'update_object', { object: 'A', u: 0.75, note: '这是说明' });
    expect(s.objects[0].position[0]).toBeCloseTo(0.25);
    expect(s.objects[0].note).toBe('这是说明');
  });
  it('set_keyframes：关键帧按时间排序', () => {
    const s = makeScene([{ id: 'a', name: 'A' }]);
    runTool(s, 'set_keyframes', { object: 'A', frames: [{ t: 2, u: 0.9 }, { t: 1, u: 0.1 }] });
    expect(s.objects[0].keyframes.map((k) => k.t)).toEqual([1, 2]);
  });
  it('add_label：同时新建一段讲解', () => {
    const s = makeScene();
    const n = s.narration.spots.length;
    runTool(s, 'add_label', { label_zh: '游客中心', u: 0.8, v: 0.8, narration_zh: '这里是游客中心' });
    expect(s.objects.length).toBe(1);
    expect(s.narration.spots.length).toBe(n + 1);
  });
  it('set_experience：设置落地页', () => {
    const s = makeScene();
    runTool(s, 'set_experience', { landingTitle: '欢迎', theme: '#ff8800' });
    expect(s.settings.landing.enabled).toBe(true);
    expect(s.settings.landing.theme).toBe('#ff8800');
  });
  it('找不到物体时返回提示，不报错', () => {
    const s = makeScene();
    expect(runTool(s, 'update_object', { object: '不存在' })).toContain('没有找到');
  });
});
