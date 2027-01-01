/* 场景数据结构：编辑器、手机导览页、后端共用（与 docs/openapi.yaml 中的 Scene 一致） */
export const LANG_KEYS = ['zh', 'en', 'fr', 'pt', 'ar'] as const;
export type LangKey = (typeof LANG_KEYS)[number];
export type I18nText = Partial<Record<LangKey, string>>;
export type Vec3 = [number, number, number];

export type EnterType = 'none' | 'fade' | 'pop' | 'rise' | 'drop' | 'spin' | 'unfold';
export type LoopType = 'none' | 'bob' | 'spin' | 'pulse' | 'sway';
export type ActionType = 'none' | 'card' | 'narrate' | 'show' | 'hide' | 'toggle' | 'link' | 'sound' | 'highlight' | 'replay' | 'stop' | 'quiz' | 'form' | 'countdown' | 'goto';
/** 事件的触发条件 */
export type EventTrigger = 'found' | 'delay' | 'click' | 'animEnd' | 'narrEnd' | 'lost';
export type ObjectType = 'image' | 'label' | 'model' | 'video' | 'gif' | 'effect';
export type EffectPreset = 'snow' | 'petals' | 'sparkle' | 'confetti' | 'fireworks' | 'ring' | 'beam';
/** 素材类型：图片 / 3D 模型（GLB）/ 视频 / GIF 动图 / 音频 */
export type AssetKind = 'image' | 'model' | 'video' | 'gif' | 'audio';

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
  /** 缺省为 image */
  kind?: AssetKind;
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
  /** 点击播放的音效（音频素材 id） */
  sound: string;
  /** 互动组件（问答 / 表单 / 倒计时）的内容 */
  widget: WidgetDef;
  /** 跳转到另一个场景（作品编号） */
  goto: string;
}

export interface WidgetDef {
  title: string;
  /** 问答选项 */
  options: string[];
  /** 正确选项序号（-1 = 没有标准答案，只收集选择） */
  answer: number;
  /** 倒计时秒数 */
  seconds: number;
  /** 表单字段 */
  fields: string[];
  /** 完成后显示的文字 */
  done: string;
}

/**
 * 场景里的物体。坐标以识别图（海报）中心为原点，海报宽度 = 1：
 * x 向右、y 向海报上方、z 垂直海报朝外。与 MindAR 锚点坐标一致。
 */
export interface SceneObject {
  id: string;
  name: string;
  /** 这一层的说明（创作者自己写，只在编辑器里显示） */
  note: string;
  /** 锁定：编辑器里不能点选和拖动 */
  locked: boolean;
  /** 只在编辑器里隐藏（手机上照常显示） */
  hidden: boolean;
  /** 所属分组名（空 = 不分组） */
  group: string;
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
  /** 视频 / 模型的播放设置 */
  media: ObjectMedia;
  /** 其他事件（点击时的主动作仍写在 click 里） */
  events: SceneEvent[];
  /** 特效参数（type = effect 时使用） */
  fx: EffectParams;
  /** 关键帧（第 0 秒 = 物体本身的位置），按时间排序 */
  keyframes: Keyframe[];
  /** 关键帧播完后循环 */
  kfLoop: boolean;
}

export interface EffectParams {
  preset: EffectPreset;
  color: string;
  /** 粒子数量 10~400 */
  count: number;
  /** 粒子大小倍数 */
  size: number;
  /** 速度倍数 */
  speed: number;
}

/** 一条事件：当 on 发生时，延迟 after 秒，执行 do */
export interface SceneEvent {
  id: string;
  on: EventTrigger;
  /** 延迟执行（秒） */
  after: number;
  /** on = narrEnd 时：哪段讲解结束（空 = 任意讲解） */
  when: string;
  do: ObjectClick;
}

export interface ObjectMedia {
  loop: boolean;
  muted: boolean;
  /** 抠像颜色（#RRGGBB），空 = 不抠像 */
  chroma: string;
  /** 抠像容差 0~1 */
  similarity: number;
  /** 自动播放模型自带的动画 */
  modelAnim: boolean;
  /** 透明视频打包方式：none 普通 / side 左彩色右透明 / stack 上彩色下透明 */
  alphaPack: 'none' | 'side' | 'stack';
  /** 模型颜色叠加（#RRGGBB，空 = 原色） */
  tint: string;
  /** 播放第几段动画（-1 = 全部） */
  clip: number;
  /** 地面阴影 */
  shadow: boolean;
  /** 游客可以用手指旋转、缩放 */
  gesture: boolean;
}

export interface Keyframe {
  /** 秒，从出场延迟结束后开始计 */
  t: number;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

/** 进入 AR 之前的落地页 */
export interface Landing {
  enabled: boolean;
  title: string;
  subtitle: string;
  button: string;
  /** 主题色 #RRGGBB */
  theme: string;
  /** 背景图素材 id */
  bg: string;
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
  landing: Landing;
  /** 背景音乐（音频素材 id） */
  bgm: string;
  /** 手机端显示拍照按钮 */
  photo: boolean;
  /** 允许“放到地面”（空间 AR，不需要海报） */
  space: boolean;
  /** 识别方式：image 识别海报 / face 人脸（前置相机） */
  track: 'image' | 'face';
  /** 发布后在作品广场展示 */
  listed: boolean;
  /** 这个作品使用的语言，第一个是主语言（默认中文、英文） */
  langs: LangKey[];
  /** 所属项目 id（空 = 未分类） */
  project: string;
  /** 分享卡片：标题、描述、封面图（素材 id，空 = 识别图） */
  share: { title: string; desc: string; cover: string };
  /** 访问控制：密码（SHA-256）、开始 / 结束时间（本地时间 YYYY-MM-DDTHH:mm）、结束后的提示 */
  access: { pwHash: string; start: string; end: string; endText: string };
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
