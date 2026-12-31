import { env } from '@/config/env';
import { httpApi } from './httpApi';
import { mockApi } from './mockApi';
import type { ApiService } from './service';

/** 整个前端只通过这里访问后端。VITE_USE_MOCK=false 时切换到真实 FastAPI */
export const api: ApiService = env.useMock ? mockApi : httpApi;
export { ApiError } from './http';
export type { ApiService } from './service';
