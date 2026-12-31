import { env } from '@/config/env';
import { useAuthStore } from '@/stores/auth';

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

type Init = RequestInit & { json?: unknown; auth?: boolean };

/** 统一请求：自动带 JWT、解析 FastAPI 的 {"detail": ...} 错误 */
export async function http<T>(path: string, init: Init = {}): Promise<T> {
  const { json, auth = true, ...rest } = init;
  const headers = new Headers(rest.headers);
  const token = useAuthStore.getState().token;
  if (auth && token) headers.set('Authorization', `Bearer ${token}`);
  let body = rest.body;
  if (json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(json);
  }
  let res: Response;
  try {
    res = await fetch(env.apiBase + path, { ...rest, headers, body });
  } catch {
    throw new ApiError(0, '无法连接服务器，请检查网络或后端是否启动');
  }
  if (res.status === 401 && auth) useAuthStore.getState().logout();
  if (!res.ok) {
    let msg = res.statusText || `请求失败（${res.status}）`;
    let data: unknown;
    try {
      data = await res.json();
      const detail = (data as { detail?: unknown }).detail;
      if (typeof detail === 'string') msg = detail;
      else if (Array.isArray(detail)) msg = detail.map((d) => (d as { msg?: string }).msg || '').join('；');
    } catch {
      /* 非 JSON */
    }
    throw new ApiError(res.status, msg, data);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get('content-type') || '';
  return (ct.includes('json') ? res.json() : res.text()) as Promise<T>;
}
