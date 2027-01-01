/* 前后端接口契约（与 docs/openapi.yaml 保持一致） */
import type { LangKey, Scene, SceneStatus } from './scene';

export interface User {
  id: string;
  name: string;
  role: 'admin' | 'editor';
}
export interface LoginRequest {
  username: string;
  password: string;
}
export interface LoginResponse {
  access_token: string;
  token_type: 'bearer';
  user: User;
}
export interface SceneSummary {
  id: string;
  slug: string;
  name: string;
  thumbnail: string;
  status: SceneStatus;
  updatedAt: string;
  publishedAt: string | null;
  publishedVersion: number;
  objectCount: number;
  project: string;
}
export interface CreateSceneRequest {
  name: string;
  slug?: string;
  /** 带上完整场景（模板、Agent 生成、复制作品时使用）；不带则新建空白场景 */
  scene?: Scene;
}
export interface PublishResult {
  id: string;
  slug: string;
  version: number;
  publishedAt: string;
}
export interface TargetUploadResult {
  mindUrl: string;
  mindHash: string;
}
export type AnalyticsEventType = 'open' | 'scan_success' | 'narration_play' | 'card_open' | 'lang_change' | 'photo' | 'float_open' | 'space_open';
export interface AnalyticsEvent {
  sceneId: string;
  type: AnalyticsEventType;
  lang: LangKey;
  spotId?: string;
  /** 毫秒时间戳（演示模式记录用） */
  at?: number;
}
export type StatsRange = '7d' | '30d';
export interface DailyPoint {
  date: string;
  scans: number;
  plays: number;
}
export interface SceneStats {
  range: StatsRange;
  scans: number;
  scanSuccessRate: number;
  visitors: number;
  plays: number;
  avgDwellSec: number;
  daily: DailyPoint[];
  byLang: Record<LangKey, number>;
  topSpots: { spotId: string; plays: number }[];
  cards?: number;
  photos?: number;
}
