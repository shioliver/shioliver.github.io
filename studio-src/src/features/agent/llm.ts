/* OpenAI 兼容的 Chat Completions 客户端（GPT-6.3 / DeepSeek / 中转都走这里）。
   后端上线后，只需把 baseUrl 换成自己的代理地址（例如 /api/llm），前端代码不用改。 */
import type { ModelConfig } from './modelStore';

export interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}
export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string; detail?: 'low' | 'high' | 'auto' } };
export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | ContentPart[] | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}
export interface ChatResult {
  content: string;
  toolCalls: ToolCall[];
  finishReason: string;
  message: ChatMessage;
}
export class LlmError extends Error {}

type Json = Record<string, unknown>;

export async function chat(cfg: ModelConfig, req: { messages: ChatMessage[]; tools?: ToolDef[]; toolChoice?: string; maxTokens?: number; signal?: AbortSignal }): Promise<ChatResult> {
  if (!cfg.apiKey) throw new LlmError('还没有填写 API Key，请先到「模型接口」页面设置');
  if (!cfg.baseUrl) throw new LlmError('还没有填写接口地址，请到「模型接口」页面设置');
  if (!cfg.model) throw new LlmError('还没有填写模型名称，请到「模型接口」页面设置');
  const body: Json = { model: cfg.model, messages: req.messages };
  if (req.tools && req.tools.length) {
    body.tools = req.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
    if (req.toolChoice) body.tool_choice = { type: 'function', function: { name: req.toolChoice } };
  }
  const n = req.maxTokens ?? 4096;
  if (cfg.provider === 'openai') body.max_completion_tokens = n;
  else body.max_tokens = n;
  let res: Response;
  try {
    res = await fetch(cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
      signal: req.signal,
    });
  } catch (e) {
    if ((e as { name?: string } | null)?.name === 'AbortError') throw new LlmError('已取消');
    throw new LlmError('连不上模型接口：可能是网络不通（国内直连 OpenAI 通常不通，需要可用网络或中转地址），也可能是这个地址不允许浏览器直接调用');
  }
  const text = await res.text();
  let data: Json | null = null;
  try {
    data = JSON.parse(text) as Json;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = (data?.error as Json | undefined)?.message;
    const m = typeof err === 'string' ? err : text.slice(0, 200) || res.statusText;
    if (res.status === 401) throw new LlmError('API Key 无效或已过期：' + m);
    if (res.status === 404) throw new LlmError(`找不到模型「${cfg.model}」，或接口地址不对：` + m);
    if (res.status === 429) throw new LlmError('请求太频繁或账户额度不足：' + m);
    throw new LlmError(`模型接口报错（${res.status}）：${m}`);
  }
  const choice = (data?.choices as Json[] | undefined)?.[0];
  const msg = choice?.message as Json | undefined;
  if (!msg) throw new LlmError('模型没有返回内容，请重试');
  const toolCalls = Array.isArray(msg.tool_calls) ? (msg.tool_calls as ToolCall[]) : [];
  const content = typeof msg.content === 'string' ? msg.content : '';
  return {
    content,
    toolCalls,
    finishReason: String(choice?.finish_reason || ''),
    message: { role: 'assistant', content: content || null, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) },
  };
}

export function parseArgs<T>(call: ToolCall | undefined): T | null {
  if (!call) return null;
  try {
    return JSON.parse(call.function.arguments || '{}') as T;
  } catch {
    return null;
  }
}

/** 测试连接：发一句很短的话 */
export async function pingModel(cfg: ModelConfig) {
  const t0 = performance.now();
  const r = await chat(cfg, { messages: [{ role: 'user', content: '只回复两个字：可用' }], maxTokens: 300 });
  return { ms: Math.round(performance.now() - t0), reply: r.content.trim().slice(0, 40) };
}

/** 生成图片（OpenAI 兼容 /images/generations），返回 PNG 二进制 */
export async function generateImage(cfg: ModelConfig, model: string, prompt: string, opts: { transparent?: boolean; size?: string } = {}): Promise<Blob> {
  if (!cfg.apiKey) throw new LlmError('还没有填写 API Key，请先到「模型接口」页面设置');
  const body: Json = { model: model || 'gpt-image-1', prompt, n: 1, size: opts.size || '1024x1024' };
  if (opts.transparent) body.background = 'transparent';
  let res: Response;
  try {
    res = await fetch(cfg.baseUrl.replace(/\/+$/, '') + '/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new LlmError('连不上图片接口：请检查网络或接口地址');
  }
  const text = await res.text();
  let data: Json | null = null;
  try {
    data = JSON.parse(text) as Json;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = (data?.error as Json | undefined)?.message;
    throw new LlmError(`图片接口报错（${res.status}）：${typeof err === 'string' ? err : text.slice(0, 200)}`);
  }
  const item = (data?.data as Json[] | undefined)?.[0];
  if (item && typeof item.b64_json === 'string') {
    const bin = atob(item.b64_json);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: 'image/png' });
  }
  if (item && typeof item.url === 'string') {
    try {
      return await (await fetch(item.url)).blob();
    } catch {
      throw new LlmError('图片已生成，但下载失败（图片地址不允许浏览器直接读取）');
    }
  }
  throw new LlmError('图片接口没有返回图片');
}

/** 流式对话：边生成边回调文字（OpenAI 兼容 stream=true，GPT / DeepSeek 都支持） */
export async function chatStream(cfg: ModelConfig, req: { messages: ChatMessage[]; maxTokens?: number; signal?: AbortSignal }, onDelta: (text: string) => void): Promise<string> {
  if (!cfg.apiKey) throw new LlmError('还没有填写 API Key，请先到「设置 → 模型接口」填写');
  const body: Json = { model: cfg.model, messages: req.messages, stream: true };
  const n = req.maxTokens ?? 2048;
  if (cfg.provider === 'openai') body.max_completion_tokens = n;
  else body.max_tokens = n;
  let res: Response;
  try {
    res = await fetch(cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
      signal: req.signal,
    });
  } catch (e) {
    if ((e as { name?: string } | null)?.name === 'AbortError') throw new LlmError('已停止');
    throw new LlmError('连不上模型接口：请检查网络或接口地址（国内直连 OpenAI 通常不通）');
  }
  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => '');
    if (res.status === 401) throw new LlmError('API Key 无效或已过期');
    throw new LlmError(`模型接口报错（${res.status}）：${t.slice(0, 200)}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', all = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        const l = line.trim();
        if (!l.startsWith('data:')) continue;
        const data = l.slice(5).trim();
        if (data === '[DONE]') return all;
        try {
          const j = JSON.parse(data) as Json;
          const delta = ((j.choices as Json[] | undefined)?.[0]?.delta as Json | undefined)?.content;
          if (typeof delta === 'string' && delta) {
            all += delta;
            onDelta(delta);
          }
        } catch {
          /* 半行数据，等下一块 */
        }
      }
    }
  } catch (e) {
    if ((e as { name?: string } | null)?.name === 'AbortError') throw new LlmError('已停止');
    throw e;
  }
  return all;
}

/**
 * 流式对话 + 工具调用：文字边生成边回调，工具调用的参数分段到达后拼好再返回。
 * 结果和 chat() 一样，可以直接替换。
 */
export async function chatStreamTools(
  cfg: ModelConfig,
  req: { messages: ChatMessage[]; tools?: ToolDef[]; maxTokens?: number; signal?: AbortSignal },
  onDelta: (text: string) => void,
): Promise<ChatResult> {
  if (!cfg.apiKey) throw new LlmError('还没有填写 API Key，请先到「设置 → 模型接口」填写');
  const body: Json = { model: cfg.model, messages: req.messages, stream: true };
  if (req.tools && req.tools.length) body.tools = req.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
  const n = req.maxTokens ?? 4096;
  if (cfg.provider === 'openai') body.max_completion_tokens = n;
  else body.max_tokens = n;
  let res: Response;
  try {
    res = await fetch(cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
      signal: req.signal,
    });
  } catch (e) {
    if ((e as { name?: string } | null)?.name === 'AbortError') throw new LlmError('已停止');
    throw new LlmError('连不上模型接口：请检查网络或接口地址（国内直连 OpenAI 通常不通）');
  }
  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => '');
    if (res.status === 401) throw new LlmError('API Key 无效或已过期');
    if (res.status === 429) throw new LlmError('请求太频繁或账户额度不足');
    throw new LlmError(`模型接口报错（${res.status}）：${t.slice(0, 200)}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', content = '', finish = '';
  const calls: { id: string; name: string; args: string }[] = [];
  const handle = (data: string) => {
    if (data === '[DONE]') return true;
    try {
      const j = JSON.parse(data) as Json;
      const ch = (j.choices as Json[] | undefined)?.[0];
      if (!ch) return false;
      if (typeof ch.finish_reason === 'string') finish = ch.finish_reason;
      const delta = (ch.delta || {}) as Json;
      if (typeof delta.content === 'string' && delta.content) {
        content += delta.content;
        onDelta(delta.content);
      }
      const tcs = delta.tool_calls as Json[] | undefined;
      (tcs || []).forEach((tc, k) => {
        const idx = typeof tc.index === 'number' ? tc.index : k;
        const fn = (tc.function || {}) as Json;
        const cur = calls[idx] || (calls[idx] = { id: '', name: '', args: '' });
        if (typeof tc.id === 'string' && tc.id) cur.id = tc.id;
        if (typeof fn.name === 'string') cur.name += fn.name;
        if (typeof fn.arguments === 'string') cur.args += fn.arguments;
      });
    } catch {
      /* 半行数据，等下一块 */
    }
    return false;
  };
  try {
    outer: for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        const l = line.trim();
        if (l.startsWith('data:') && handle(l.slice(5).trim())) break outer;
      }
    }
    if (buf.trim().startsWith('data:')) handle(buf.trim().slice(5).trim());
  } catch (e) {
    if ((e as { name?: string } | null)?.name === 'AbortError') throw new LlmError('已停止');
    throw e;
  }
  const toolCalls: ToolCall[] = calls.filter(Boolean).filter((c) => c.name).map((c, i) => ({ id: c.id || `call_${i}`, type: 'function', function: { name: c.name, arguments: c.args || '{}' } }));
  return {
    content,
    toolCalls,
    finishReason: finish,
    message: { role: 'assistant', content: content || null, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) },
  };
}
