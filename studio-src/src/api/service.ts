import type { Asset, AssetKind, Scene } from '@/types/scene';
import type {
  AnalyticsEvent, CreateSceneRequest, LoginRequest, LoginResponse, PublishResult, SceneStats, SceneSummary, StatsRange, TargetUploadResult, User,
} from '@/types/api';

/** 前端依赖的全部后端能力。真实后端（httpApi）和演示数据（mockApi）实现同一个接口 */
export interface ApiService {
  login(body: LoginRequest): Promise<LoginResponse>;
  me(): Promise<User>;
  listScenes(): Promise<SceneSummary[]>;
  createScene(body: CreateSceneRequest): Promise<Scene>;
  getScene(id: string): Promise<Scene>;
  saveScene(scene: Scene): Promise<Scene>;
  deleteScene(id: string): Promise<void>;
  publishScene(id: string): Promise<PublishResult>;
  getPublishedScene(slug: string): Promise<Scene>;
  uploadAsset(sceneId: string, file: Blob, meta: { name: string; w: number; h: number; kind?: AssetKind }): Promise<Asset>;
  deleteAsset(sceneId: string, assetId: string): Promise<void>;
  uploadTargetMind(sceneId: string, data: Uint8Array, hash: string): Promise<TargetUploadResult>;
  getStats(sceneId: string, range: StatsRange): Promise<SceneStats>;
  track(evt: AnalyticsEvent): Promise<void>;
}
