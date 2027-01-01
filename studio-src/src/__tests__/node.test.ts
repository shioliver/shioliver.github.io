// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { accessState, diffScenes, hashPassword } from '@/lib/versions';
import { chatStream } from '@/features/agent/llm';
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
