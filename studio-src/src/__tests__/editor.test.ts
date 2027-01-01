import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '@/stores/editor';
import { align, distribute, groupSelected, renameGroup, setFlag, ungroup } from '@/features/editor/arrange';
import { makeScene } from './helpers';

const st = () => useEditorStore.getState();
const obj = (id: string) => st().scene!.objects.find((o) => o.id === id)!;

beforeEach(() => {
  st().load(makeScene([
    { id: 'a', name: 'A', position: [0, 0, 0.1], scale: [0.2, 0.2, 0.2] },
    { id: 'b', name: 'B', position: [0.4, 0.1, 0.1], scale: [0.2, 0.2, 0.2], click: { action: 'show', targets: ['c'] } },
    { id: 'c', name: 'C', position: [-0.3, 0.3, 0.1], scale: [0.1, 0.1, 0.1], events: [{ on: 'found', do: { action: 'highlight', targets: ['a'] } }] },
  ]));
});

describe('撤销、重做和历史记录', () => {
  it('移动后历史里记一条「移动「A」」，可以撤销和重做', () => {
    st().patchObject('a', { position: [0.2, 0, 0.1] });
    expect(st().pastMeta.at(-1)?.label).toBe('移动「A」');
    st().undo();
    expect(obj('a').position[0]).toBe(0);
    st().redo();
    expect(obj('a').position[0]).toBe(0.2);
  });
  it('跳回历史中的某一步', () => {
    st().patchObject('a', { position: [0.1, 0, 0.1] });
    st().patchObject('a', { position: [0.2, 0, 0.1] });
    st().patchObject('a', { position: [0.3, 0, 0.1] });
    st().jumpHistory(2);
    expect(obj('a').position[0]).toBe(0.1);
    expect(st().futureMeta.length).toBe(2);
  });
  it('新增、删除、改事件各有对应说明', () => {
    st().addObject({ id: 'd', name: 'D', type: 'image' });
    expect(st().pastMeta.at(-1)?.label).toBe('新增「D」');
    st().patchObject('a', { events: [] , click: { ...obj('a').click, action: 'card' } });
    expect(st().pastMeta.at(-1)?.label).toBe('修改事件「A」');
    st().removeObject('d');
    expect(st().pastMeta.at(-1)?.label).toBe('删除「D」');
  });
});

describe('多选', () => {
  it('按住 Shift 点击累加、再点一次取消', () => {
    st().select('a');
    st().select('b', true);
    expect(st().selectedIds).toEqual(['a', 'b']);
    st().select('a', true);
    expect(st().selectedIds).toEqual(['b']);
  });
  it('批量删除后，其他物体的点击和事件目标里也清掉', () => {
    st().setSelection(['a', 'c']);
    st().removeSelected();
    expect(st().scene!.objects.map((o) => o.id)).toEqual(['b']);
    expect(obj('b').click.targets).toEqual([]);
    expect(st().selectedIds).toEqual([]);
  });
  it('批量复制', () => {
    st().setSelection(['a', 'b']);
    st().duplicateSelected();
    expect(st().scene!.objects.length).toBe(5);
    expect(st().selectedIds.length).toBe(2);
    expect(st().selectedIds).not.toContain('a');
  });
});

describe('对齐、分布、分组、锁定', () => {
  it('左对齐：左边缘对齐到最左的物体', () => {
    st().setSelection(['a', 'b']);
    align('left');
    expect(obj('a').position[0]).toBeCloseTo(0);
    expect(obj('b').position[0]).toBeCloseTo(0);
  });
  it('顶对齐', () => {
    st().setSelection(['a', 'b']);
    align('top');
    expect(obj('a').position[1] + 0.1).toBeCloseTo(obj('b').position[1] + 0.1);
  });
  it('左右等距分布', () => {
    st().setSelection(['a', 'b', 'c']);
    distribute(0);
    const xs = ['c', 'a', 'b'].map((id) => obj(id).position[0]);
    expect(xs[1] - xs[0]).toBeCloseTo(xs[2] - xs[1]);
  });
  it('锁定的物体不参与对齐', () => {
    setFlag(['b'], 'locked', true);
    st().setSelection(['a', 'b', 'c']);
    align('left');
    expect(obj('b').position[0]).toBe(0.4);
  });
  it('成组、改名、取消分组', () => {
    st().setSelection(['a', 'b']);
    const g = groupSelected();
    expect(g).toBe('分组 1');
    expect(obj('a').group).toBe('分组 1');
    renameGroup('分组 1', '按钮组');
    expect(obj('b').group).toBe('按钮组');
    ungroup('按钮组');
    expect(obj('a').group).toBe('');
  });
  it('编辑器隐藏后从选中里移除', () => {
    st().setSelection(['a', 'b']);
    setFlag(['a'], 'hidden', true);
    expect(obj('a').hidden).toBe(true);
    expect(st().selectedIds).toEqual(['b']);
  });
});
