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

const endpoint = (cfg: ModelConfig, path: string) => cfg.baseUrl.replace(/\/+$/, '') + path;
function checkConfig(cfg: ModelConfig) {
  if (!cfg.apiKey) throw new LlmError('还没有填写 API Key，请先到「设置 → 模型接口」填写');
  if (!cfg.baseUrl) throw new LlmError('还没有填写接口地址，请到「设置 → 模型接口」填写');
  if (!cfg.model) throw new LlmError('还没有填写模型名称，请到「设置 → 模型接口」填写');
}
/** 组装请求体：消息、工具、输出长度（GPT 用 max_completion_tokens，其他用 max_tokens） */
function chatBody(cfg: ModelConfig, req: { messages: ChatMessage[]; tools?: ToolDef[]; toolChoice?: string; maxTokens?: number }, stream: boolean, defTokens: number): Json {
  const body: Json = { model: cfg.model, messages: req.messages };
  if (stream) body.stream = true;
  if (req.tools && req.tools.length) {
    body.tools = req.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
    if (req.toolChoice) body.tool_choice = { type: 'function', function: { name: req.toolChoice } };
  }
  const n = req.maxTokens ?? defTokens;
  if (cfg.provider === 'openai') body.max_completion_tokens = n;
  else body.max_tokens = n;
  return body;
}
const isAbort = (e: unknown) => (e as { name?: string } | null)?.name === 'AbortError';
/** 发请求：统一处理连不上、已停止 */
async function post(cfg: ModelConfig, path: string, body: Json, signal?: AbortSignal, what = '模型接口'): Promise<Response> {
  try {
    return await fetch(endpoint(cfg, path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (isAbort(e)) throw new LlmError('已停止');
    throw new LlmError(`连不上${what}：可能是网络不通（国内直连 OpenAI 通常不通，需要可用网络或中转地址），也可能是这个地址不允许浏览器直接调用`);
  }
}
/** 统一的错误提示（状态码 → 中文） */
async function failOf(cfg: ModelConfig, res: Response, what = '模型接口'): Promise<LlmError> {
  const text = await res.text().catch(() => '');
  let m = text.slice(0, 200) || res.statusText;
  try {
    const err = ((JSON.parse(text) as Json).error as Json | undefined)?.message;
    if (typeof err === 'string') m = err;
  } catch {
    /* 不是 JSON */
  }
  if (res.status === 401) return new LlmError('API Key 无效或已过期：' + m);
  if (res.status === 404) return new LlmError(`找不到模型「${cfg.model}」，或接口地址不对：` + m);
  if (res.status === 429) return new LlmError('请求太频繁或账户额度不足：' + m);
  return new LlmError(`${what}报错（${res.status}）：${m}`);
}
/** 逐行读取流式返回的 data: 数据，回调返回 true 表示结束 */
async function readSSE(res: Response, onData: (data: string) => boolean | void) {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        const l = line.trim();
        if (l.startsWith('data:') && onData(l.slice(5).trim())) return;
      }
    }
    if (buf.trim().startsWith('data:')) onData(buf.trim().slice(5).trim());
  } catch (e) {
    if (isAbort(e)) throw new LlmError('已停止');
    throw e;
  }
}
const toResult = (content: string, toolCalls: ToolCall[], finishReason: string): ChatResult => ({
  content, toolCalls, finishReason,
  message: { role: 'assistant', content: content || null, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) },
});

export async function chat(cfg: ModelConfig, req: { messages: ChatMessage[]; tools?: ToolDef[]; toolChoice?: string; maxTokens?: number; signal?: AbortSignal }): Promise<ChatResult> {
  checkConfig(cfg);
  const res = await post(cfg, '/chat/completions', chatBody(cfg, req, false, 4096), req.signal);
  if (!res.ok) throw await failOf(cfg, res);
  let data: Json | null = null;
  try {
    data = (await res.json()) as Json;
  } catch {
    data = null;
  }
  const choice = (data?.choices as Json[] | undefined)?.[0];
  const msg = choice?.message as Json | undefined;
  if (!msg) throw new LlmError('模型没有返回内容，请重试');
  const toolCalls = Array.isArray(msg.tool_calls) ? (msg.tool_calls as ToolCall[]) : [];
  return toResult(typeof msg.content === 'string' ? msg.content : '', toolCalls, String(choice?.finish_reason || ''));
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
  if (!cfg.apiKey) throw new LlmError('还没有填写 API Key，请先到「设置 → 模型接口」填写');
  const body: Json = { model: model || 'gpt-image-1', prompt, n: 1, size: opts.size || '1024x1024' };
  if (opts.transparent) body.background = 'transparent';
  const res = await post(cfg, '/images/generations', body, undefined, '图片接口');
  if (!res.ok) throw await failOf(cfg, res, '图片接口');
  const data = (await res.json().catch(() => null)) as Json | null;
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
  return (await chatStreamTools(cfg, { ...req, maxTokens: req.maxTokens ?? 2048 }, onDelta)).content;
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
  const res = await post(cfg, '/chat/completions', chatBody(cfg, req, true, 4096), req.signal);
  if (!res.ok || !res.body) throw await failOf(cfg, res);
  let content = '', finish = '';
  const calls: { id: string; name: string; args: string }[] = [];
  await readSSE(res, (data) => {
    if (data === '[DONE]') return true;
    try {
      const ch = ((JSON.parse(data) as Json).choices as Json[] | undefined)?.[0];
      if (!ch) return false;
      if (typeof ch.finish_reason === 'string') finish = ch.finish_reason;
      const delta = (ch.delta || {}) as Json;
      if (typeof delta.content === 'string' && delta.content) {
        content += delta.content;
        onDelta(delta.content);
      }
      ((delta.tool_calls as Json[] | undefined) || []).forEach((tc, k) => {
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
  });
  const toolCalls: ToolCall[] = calls.filter((c) => c && c.name).map((c, n) => ({ id: c.id || `call_${n}`, type: 'function', function: { name: c.name, arguments: c.args || '{}' } }));
  return toResult(content, toolCalls, finish);
}
