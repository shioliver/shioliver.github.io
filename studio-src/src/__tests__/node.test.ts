// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { accessState, diffScenes, hashPassword } from '@/lib/versions';
import { chatStream, chatStreamTools } from '@/features/agent/llm';
import { summarizeEdit } from '@/features/agent/editAgent';
import { makeScene } from './helpers';

describe('访问控制', () => {
  const base = { pwHash: '', start: '', end: '', endText: '' };
  it('没设置时所有人可看', () => expect(accessState(base, false)).toBe('open'));
  it('设了密码、还没输入时要求密码', () => expect(accessState({ ...base, pwHash: 'x' }, false)).toBe('password'));
  it('输过密码后放行', () => expect(accessState({ ...base, pwHash: 'x' }, true)).toBe('open'));
  it('开始时间在明天：未开始', () => expect(accessState({ ...base, start: new Date(Date.now() + 864e5).toISOString() }, false)).toBe('notStarted'));
  it('结束时间在昨天：已结束（即使输过密码）', () => expect(accessState({ ...base, pwHash: 'x', end: new Date(Date.now() - 864e5).toISOString() }, true)).toBe('ended'));
  it('密码加密后不含原文，同一密码结果一致', async () => {
    const a = await hashPassword('1234'), b = await hashPassword('1234'), c = await hashPassword('12345');
    expect(a).toHaveLength(64);
    expect(a).not.toContain('1234');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe('版本对比', () => {
  it('列出新增、删除、修改的物体', () => {
    const old = makeScene([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
    const cur = makeScene([{ id: 'a', name: 'A', position: [0.3, 0, 0.1] }, { id: 'c', name: 'C' }]);
    const d = diffScenes(cur, old);
    expect(d.added).toEqual(['C']);
    expect(d.removed).toEqual(['B']);
    expect(d.changed).toEqual(['A']);
  });
});

describe('流式输出', () => {
  it('逐段收到文字，遇到 [DONE] 结束，半行数据能正确拼接', async () => {
    const chunks = [
      'data: {"choices":[{"delta":{"content":"你"}}]}\n\ndata: {"choices":[{"del',
      'ta":{"content":"好"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"！"}}]}\n\ndata: [DONE]\n\n',
    ];
    const body = new ReadableStream({
      start(c) {
        chunks.forEach((x) => c.enqueue(new TextEncoder().encode(x)));
        c.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 200 })));
    const got: string[] = [];
    const all = await chatStream({ provider: 'openai', baseUrl: 'https://x/v1', model: 'm', vision: false, apiKey: 'k' }, { messages: [{ role: 'user', content: 'hi' }] }, (d) => got.push(d));
    expect(got).toEqual(['你', '好', '！']);
    expect(all).toBe('你好！');
    vi.unstubAllGlobals();
  });
  it('没填 Key 时给出中文提示', async () => {
    await expect(chatStream({ provider: 'openai', baseUrl: 'https://x/v1', model: 'm', vision: false, apiKey: '' }, { messages: [] }, () => undefined)).rejects.toThrow('API Key');
  });
  it('Key 错误（401）时给出中文提示', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":{"message":"bad"}}', { status: 401 })));
    await expect(chatStream({ provider: 'openai', baseUrl: 'https://x/v1', model: 'm', vision: false, apiKey: 'k' }, { messages: [] }, () => undefined)).rejects.toThrow('无效');
    vi.unstubAllGlobals();
  });
});

describe('对话编辑：流式工具调用', () => {
  it('工具参数分多段到达时能拼完整，文字和工具调用同时返回', async () => {
    const ev = (d: unknown) => `data: ${JSON.stringify({ choices: [{ delta: d }] })}\n\n`;
    const chunks = [
      ev({ content: '好的，' }),
      ev({ tool_calls: [{ index: 0, id: 'c1', function: { name: 'update_object', arguments: '{"object":"村' } }] }),
      ev({ tool_calls: [{ index: 0, function: { arguments: '史馆","scale":0.4}' } }] }),
      ev({ tool_calls: [{ index: 1, id: 'c2', function: { name: 'set_title', arguments: '{"title":"新名字"}' } }] }),
      ev({ content: '放大了。' }),
      'data: [DONE]\n\n',
    ];
    const body = new ReadableStream({ start(c) { chunks.forEach((x) => c.enqueue(new TextEncoder().encode(x))); c.close(); } });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 200 })));
    const got: string[] = [];
    const r = await chatStreamTools({ provider: 'openai', baseUrl: 'https://x/v1', model: 'm', vision: false, apiKey: 'k' }, { messages: [] }, (d) => got.push(d));
    expect(got.join('')).toBe('好的，放大了。');
    expect(r.toolCalls.length).toBe(2);
    expect(JSON.parse(r.toolCalls[0].function.arguments)).toEqual({ object: '村史馆', scale: 0.4 });
    expect(r.toolCalls[1].function.name).toBe('set_title');
    vi.unstubAllGlobals();
  });
});

describe('转码工具（发布、同步共用）', () => {
  it('中文文本往返不变，扩展名按类型判断', async () => {
    const { utf8ToB64, b64ToUtf8, extOfAsset } = await import('@/lib/bytes');
    expect(b64ToUtf8(utf8ToB64('川村 AR 导览 ✓'))).toBe('川村 AR 导览 ✓');
    expect(extOfAsset('image', 'image/png; charset=binary')).toBe('png');
    expect(extOfAsset('model', '')).toBe('glb');
  });
});

describe('对话编辑：改动汇总', () => {
  it('列出新增、删除、修改的物体和其他改动', () => {
    const a = makeScene([{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }]);
    const b = makeScene([{ id: 'x', name: 'X', position: [0.2, 0, 0.1] }, { id: 'z', name: 'Z' }]);
    b.settings.name = '改名了';
    const d = summarizeEdit(a, b);
    expect(d.added).toEqual(['z']);
    expect(d.removed).toEqual(['Y']);
    expect(d.changed).toEqual(['x']);
    expect(d.other).toContain('作品设置');
  });
});
