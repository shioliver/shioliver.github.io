import { describe, expect, it } from 'vitest';
import { normalizeScene, normalizeLangs, sceneLangs } from '@/features/scene/normalize';
import { describeLayer, clickEffect } from '@/features/editor/describe';
import { checkScene } from '@/features/scene/checks';
import { UI } from '@/features/guide/i18n';
import { makeScene } from './helpers';

describe('数据兼容（旧作品打开后自动补默认值）', () => {
  it('旧物体补上事件、媒体、互动组件字段', () => {
    const s = normalizeScene({ objects: [{ id: 'a', name: 'A', type: 'image', click: { action: 'card' } }] });
    const o = s.objects[0];
    expect(o.events).toEqual([]);
    expect(o.locked).toBe(false);
    expect(o.hidden).toBe(false);
    expect(o.group).toBe('');
    expect(o.media.alphaPack).toBe('none');
    expect(o.media.shadow).toBe(true);
    expect(o.click.widget.answer).toBe(-1);
    expect(o.click.goto).toBe('');
  });
  it('新作品默认只有中文和英文', () => {
    expect(sceneLangs(makeScene())).toEqual(['zh', 'en']);
  });
  it('旧作品讲解里写过法语，会自动保留法语', () => {
    expect(normalizeLangs(undefined, [{ text: { zh: '你好', fr: 'Bonjour' } }])).toEqual(['zh', 'en', 'fr']);
  });
  it('手动选择的语言里中文总排第一', () => {
    expect(normalizeLangs(['en', 'zh'], [])).toEqual(['zh', 'en']);
  });
  it('分享和访问控制有默认值', () => {
    const s = makeScene();
    expect(s.settings.share).toEqual({ title: '', desc: '', cover: '' });
    expect(s.settings.access.pwHash).toBe('');
  });
  it('特效已下线：旧作品里的特效物体打开后被去掉，其他物体保留', () => {
    const s = normalizeScene({ objects: [{ id: 'a', type: 'image' }, { id: 'fx1', type: 'effect', fx: { preset: 'snow' } }] });
    expect(s.objects.map((o) => o.id)).toEqual(['a']);
  });
  it('事件触发条件不认识时改成「识别成功时」', () => {
    const s = normalizeScene({ objects: [{ id: 'a', events: [{ on: 'xxx', do: { action: 'highlight' } }] }] });
    expect(s.objects[0].events[0].on).toBe('found');
  });
});

describe('图层说明', () => {
  it('点击弹卡片并讲解', () => {
    const s = makeScene([{ id: 'a', name: 'A', click: { action: 'card', spot: 'sp1' } }]);
    expect(clickEffect(s, s.objects[0])).toContain('弹出图文卡片');
    expect(clickEffect(s, s.objects[0])).toContain('地点一');
  });
  it('被别的物体的事件显示出来时，写明是谁', () => {
    const s = makeScene([
      { id: 'a', name: '按钮', events: [{ on: 'click', do: { action: 'show', targets: ['b'] } }] },
      { id: 'b', name: '彩蛋', visible: false },
    ]);
    expect(describeLayer(s, s.objects[1]).appear).toContain('按钮');
  });
  it('统计自动事件数量', () => {
    const s = makeScene([{ id: 'a', name: 'A', events: [{ on: 'found', do: { action: 'highlight' } }, { on: 'delay', after: 2, do: { action: 'highlight' } }] }]);
    expect(describeLayer(s, s.objects[0]).autoCount).toBe(2);
  });
  it('问答、倒计时、跳转的说明', () => {
    const s = makeScene([
      { id: 'q', click: { action: 'quiz', widget: { title: '题目' } } },
      { id: 't', click: { action: 'countdown', widget: { seconds: 10 } } },
      { id: 'g', click: { action: 'goto', goto: 'chuancun' } },
    ]);
    expect(clickEffect(s, s.objects[0])).toContain('问答');
    expect(clickEffect(s, s.objects[1])).toContain('10 秒');
    expect(clickEffect(s, s.objects[2])).toContain('chuancun');
  });
});

describe('发布前检查', () => {
  it('靠事件显示的物体不再误报「没有物体能让它出现」', () => {
    const s = makeScene([
      { id: 'a', name: '按钮', click: { action: 'card' }, events: [{ on: 'click', do: { action: 'show', targets: ['b'] } }] },
      { id: 'b', name: '彩蛋', visible: false },
    ]);
    expect(checkScene(s).some((c) => c.text.includes('彩蛋') && c.text.includes('初始隐藏'))).toBe(false);
  });
  it('只检查作品选中的语言', () => {
    const s = makeScene([{ id: 'a', click: { action: 'card' } }]);
    const miss = checkScene(s).filter((c) => c.text.includes('缺少'));
    expect(miss.every((c) => !c.text.includes('Français'))).toBe(true);
  });
});

describe('手机端界面文字', () => {
  it('五种语言的文字键完全一致', () => {
    const keys = Object.keys(UI.zh).sort();
    for (const k of Object.keys(UI) as (keyof typeof UI)[]) expect(Object.keys(UI[k]).sort()).toEqual(keys);
  });
});
