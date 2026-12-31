/* 场景数据结构：编辑器、手机导览页、后端共用（与 docs/openapi.yaml 中的 Scene 一致） */
export const LANG_KEYS = ['zh', 'en', 'fr', 'pt', 'ar'] as const;
export type LangKey = (typeof LANG_KEYS)[number];
export type I18nText = Partial<Record<LangKey, string>>;
export type Vec3 = [number, number, number];

export type EnterType = 'none' | 'fade' | 'pop' | 'rise' | 'drop' | 'spin' | 'unfold';
export type LoopType = 'none' | 'bob' | 'spin' | 'pulse' | 'sway';
export type ActionType = 'none' | 'card' | 'narrate' | 'show' | 'hide' | 'toggle' | 'link';
export type ObjectType = 'image' | 'label';

export interface Asset {
  id: string;
  name: string;
  /** 图片地址：后端返回的 URL（演示模式下是 data URL） */
  src: string;
  w: number;
  h: number;
  /** 文件内容哈希，用来判断识别数据是否需要重新生成 */
  hash: string;
  size?: number;
}

export interface ObjectAnim {
  enter: EnterType;
  delay: number;
  duration: number;
  loop: LoopType;
  speed: number;
  amp: number;
}

export interface ObjectClick {
  action: ActionType;
  /** 弹出卡片用的素材 id；空 = 自动截取识别图局部 */
  card: string;
  /** 同时播放的讲解 id */
  spot: string;
  /** 显示 / 隐藏的目标物体 id */
  targets: string[];
  url: string;
}

/**
 * 场景里的物体。坐标以识别图（海报）中心为原点，海报宽度 = 1：
 * x 向右、y 向海报上方、z 垂直海报朝外。与 MindAR 锚点坐标一致。
 */
export interface SceneObject {
  id: string;
  name: string;
  type: ObjectType;
  asset: string;
  text: I18nText;
  icon: string;
  color: string;
  position: Vec3;
  /** 角度制 */
  rotation: Vec3;
  scale: Vec3;
  opacity: number;
  visible: boolean;
  billboard: boolean;
  list: boolean;
  anim: ObjectAnim;
  click: ObjectClick;
}

export interface Spot {
  id: string;
  icon: string;
  color: string;
  name: I18nText;
  text: I18nText;
  tag?: string;
}

export interface SceneSettings {
  name: string;
  /** 海报打印宽度（米），用于换算实际尺寸 */
  printWidth: number;
}

export interface SceneTarget {
  asset: string;
  /** 识别数据 .mind 文件地址 */
  mindUrl: string;
  /** 生成 mindUrl 时识别图的 hash */
  mindHash: string;
}

export type SceneStatus = 'draft' | 'published';

export interface Scene {
  id: string;
  slug: string;
  schemaVersion: 1;
  settings: SceneSettings;
  assets: Record<string, Asset>;
  target: SceneTarget;
  narration: { intro: string; spots: Spot[] };
  objects: SceneObject[];
  status: SceneStatus;
  updatedAt: string;
  publishedAt: string | null;
  publishedVersion: number;
}
