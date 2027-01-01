/* 新建作品 Agent：理解需求 → 规划场景 → 翻译讲解 → 搭建场景（上传素材并保存） */
import { api } from '@/api';
import type { Asset, LangKey, Scene, SceneObject, Spot } from '@/types/scene';
import { normalizeObject, newId } from '@/features/scene/normalize';
import { LANG_NAMES } from '@/features/scene/constants';
import { chat, LlmError, parseArgs, type ContentPart } from './llm';
import type { ModelConfig } from './modelStore';
import { modelImage, type AgentImage } from './images';
import { planSystem, PLAN_TOOL, TRANSLATE_SYSTEM, TRANSLATE_TOOL } from './prompts';
import { r3, SPOT_COLORS, uvToPos } from './sceneMath';

export type StepKey = 'understand' | 'plan' | 'translate' | 'build';
export const STEP_LABELS: Record<StepKey, string> = { understand: '理解需求', plan: '规划场景', translate: '翻译讲解', build: '搭建场景' };
export const STEP_ORDER: StepKey[] = ['understand', 'plan', 'translate', 'build'];
export interface Progress { step: StepKey; detail: string }

export interface PlanHotspot { name_zh: string; icon: string; u: number; v: number; narration_zh: string; cardImage: number; tag_zh: string }
export interface Plan {
  title?: string;
  targetImage?: number;
  intro?: { name_zh?: string; text_zh?: string };
  hotspots?: { name_zh?: string; icon?: string; u?: number; v?: number; narration_zh?: string; cardImage?: number; tag_zh?: string }[];
  standees?: { image?: number; u?: number; v?: number; size?: number }[];
  style?: { labelEnter?: string; labelLoop?: string; baseEnter?: string };
  landing?: { subtitle?: string; button?: string; theme?: string };
}
const pick01 = (v: unknown, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0.04, Math.min(0.96, n)) : d;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);

/** 整理模型返回的方案：补默认值、限制范围，保证能直接用来搭建 */
export function normalizePlan(raw: Plan | null, imageCount: number): Plan {
  const p = (raw || {}) as Plan;
  const t = Number.isInteger(p.targetImage) && (p.targetImage as number) >= 0 && (p.targetImage as number) < imageCount ? (p.targetImage as number) : 0;
  const hs = (Array.isArray(p.hotspots) ? p.hotspots : []).slice(0, 12).map((h, i) => {
    const ci = Number(h.cardImage);
    return {
      name_zh: String(h.name_zh || `地点${i + 1}`).slice(0, 16),
      icon: String(h.icon || '📍'),
      u: pick01(h.u, 0.2 + (i % 3) * 0.3),
      v: pick01(h.v, 0.2 + Math.floor(i / 3) * 0.25),
      narration_zh: String(h.narration_zh || ''),
      cardImage: Number.isInteger(ci) && ci >= 0 && ci < imageCount && ci !== t ? ci : -1,
      tag_zh: String(h.tag_zh || ''),
    };
  });
  return {
    title: String(p.title || '未命名作品').slice(0, 24),
    targetImage: t,
    intro: { name_zh: p.intro?.name_zh || '开场介绍', text_zh: p.intro?.text_zh || '' },
    hotspots: hs,
    standees: (p.standees || []).filter((sd) => Number.isInteger(sd.image) && (sd.image as number) !== t && (sd.image as number) < imageCount).slice(0, 6),
    style: p.style || {},
    landing: p.landing || {},
  };
}

function imageContent(cfg: ModelConfig, images: AgentImage[]) {
  return images.map((im, i) => `${i}. 「${im.name}」 ${im.w}×${im.h} 宽高比 ${im.features.aspect} 透明区域 ${Math.round(im.features.transparentRatio * 100)}% 亮度 ${im.features.brightness} 主色 ${im.features.dominant}`);
}

/** 第一步：出方案（可以在上一版方案基础上按用户意见修改） */
export async function planWork(
  cfg: ModelConfig,
  input: { prompt: string; images: AgentImage[]; langs: LangKey[]; prev?: Plan | null; feedback?: string; signal?: AbortSignal },
  onProgress?: (p: Progress) => void,
): Promise<Plan> {
  const { prompt, images, langs, prev, feedback, signal } = input;
  if (!images.length) throw new LlmError('请至少上传一张图片作为识别图');
  onProgress?.({ step: 'understand', detail: cfg.vision ? `准备 ${images.length} 张图片给模型看` : `读取 ${images.length} 张图片的尺寸和特征` });
  let text = `用户需求：${prompt.trim() || '（没有写描述，请按图片自动规划）'}\n讲解语言：${langs.map((l) => LANG_NAMES[l]).join('、')}\n图片列表：\n${imageContent(cfg, images).join('\n')}`;
  if (prev) text += `\n\n上一版方案（JSON）：\n${JSON.stringify(prev)}\n\n用户的修改意见：${feedback || '（无）'}\n请在上一版方案的基础上修改：用户没提到的部分保持不变，热点的位置 u、v 不要无故改动。`;
  const content: ContentPart[] = [{ type: 'text', text }];
  if (cfg.vision) {
    for (let i = 0; i < images.length; i++) {
      content.push({ type: 'text', text: `图 ${i}：` });
      content.push({ type: 'image_url', image_url: { url: await modelImage(images[i].dataUrl, i === 0 ? 1024 : 512), detail: i === 0 ? 'high' : 'low' } });
    }
  }
  if (signal?.aborted) throw new LlmError('已停止');
  onProgress?.({ step: 'plan', detail: '判断哪张是识别图、哪些是卡片，定位地标并写讲解' });
  const res = await chat(cfg, { messages: [{ role: 'system', content: planSystem(cfg.vision) }, { role: 'user', content }], tools: [PLAN_TOOL], toolChoice: PLAN_TOOL.name, maxTokens: 6000, signal });
  const raw = parseArgs<Plan>(res.toolCalls.find((t) => t.function.name === PLAN_TOOL.name));
  if (!raw || !Array.isArray(raw.hotspots)) throw new LlmError('模型没有返回有效的场景规划，请重试；如果多次失败，换一个更强的模型');
  return normalizePlan(raw, images.length);
}

/** 第二步：严格按确认过的方案翻译、搭建场景（不再重新规划） */
export async function buildWork(
  cfg: ModelConfig,
  input: { plan: Plan; images: AgentImage[]; langs: LangKey[]; project?: string; signal?: AbortSignal },
  onProgress: (p: Progress) => void,
): Promise<{ scene: Scene; notes: string[] }> {
  const { images, langs, signal } = input;
  const plan = normalizePlan(input.plan, images.length);
  const check = () => { if (signal?.aborted) throw new LlmError('已停止'); };
  const notes: string[] = [];
  const tIdx = plan.targetImage as number;
  const title = plan.title as string;
  notes.push(`识别图：「${images[tIdx].name}」`);
  const hs = plan.hotspots as PlanHotspot[];
  const intro: Spot = { id: 'intro', icon: '🎬', color: '#c9822e', name: { zh: plan.intro?.name_zh || '开场介绍' }, text: { zh: plan.intro?.text_zh || '' } };
  const spots: Spot[] = [intro, ...hs.map((h, i) => ({ id: `sp${i + 1}`, icon: h.icon || '📍', color: SPOT_COLORS[i % SPOT_COLORS.length], name: { zh: h.name_zh || `地点${i + 1}` }, text: { zh: h.narration_zh || '' }, tag: h.tag_zh }))];

  const others = langs.filter((l) => l !== 'zh');
  for (const [n, lang] of others.entries()) {
    check();
    onProgress({ step: 'translate', detail: `翻译成${LANG_NAMES[lang]}（${n + 1}/${others.length}）` });
    try {
      const tr = await chat(cfg, {
        messages: [{ role: 'system', content: TRANSLATE_SYSTEM }, { role: 'user', content: `目标语言：${LANG_NAMES[lang]}\n${JSON.stringify(spots.map((s) => ({ id: s.id, name: s.name.zh, text: s.text.zh })))}` }],
        tools: [TRANSLATE_TOOL], toolChoice: TRANSLATE_TOOL.name, maxTokens: 6000, signal,
      });
      const out = parseArgs<{ items?: { id: string; name: string; text: string }[] }>(tr.toolCalls[0]);
      (out?.items || []).forEach((it) => {
        const s = spots.find((x) => x.id === it.id);
        if (s) {
          s.name[lang] = it.name;
          s.text[lang] = it.text;
        }
      });
      if (!out?.items?.length) notes.push(`${LANG_NAMES[lang]}翻译没有返回结果，可以在讲解里补充`);
    } catch (e) {
      notes.push(`${LANG_NAMES[lang]}翻译失败：${e instanceof Error ? e.message : '未知错误'}`);
    }
  }

  check();
  onProgress({ step: 'build', detail: '上传素材，摆放识别图、标签和动画' });
  const created = await api.createScene({ name: title });
  const assets: Record<string, Asset> = {};
  const assetIds: string[] = [];
  for (const im of images) {
    const a = await api.uploadAsset(created.id, im.blob, { name: im.name, w: im.w, h: im.h, kind: 'image' });
    const asset: Asset = { ...a, kind: 'image', hash: a.hash || im.hash };
    assets[asset.id] = asset;
    assetIds.push(asset.id);
  }
  const targetId = assetIds[tIdx];
  const lp = plan.landing || {};
  const landing = { enabled: !!(lp.subtitle || lp.button), title, subtitle: (lp.subtitle || '').slice(0, 40), button: (lp.button || '').slice(0, 12), theme: /^#[0-9a-f]{6}$/i.test(lp.theme || '') ? (lp.theme as string) : '#1f6bff', bg: '' };
  if (landing.enabled) notes.push(`已生成落地页：「${landing.subtitle || title}」`);
  let scene: Scene = { ...created, settings: { name: title, printWidth: 0.6, landing, bgm: '', photo: true, space: true, track: 'image', listed: true, langs, project: input.project || '', share: { title: '', desc: '', cover: '' }, access: { pwHash: '', start: '', end: '', endText: '' } }, assets, target: { asset: targetId, mindUrl: '', mindHash: '' }, narration: { intro: intro.text.zh ? 'intro' : '', spots }, objects: [] };
  const st = plan.style || {};
  const objects: SceneObject[] = [
    normalizeObject({
      id: 'base_' + targetId, name: images[tIdx].name, type: 'image', asset: targetId, position: [0, 0, 0.05], rotation: [0, 0, 0], scale: [1.02, 1.02, 1.02], list: false,
      anim: { enter: oneOf(st.baseEnter, ['spin', 'fade', 'pop', 'rise'] as const, 'spin'), delay: 0, duration: 1.1, loop: 'none', speed: 1, amp: 1 }, click: { action: 'none' },
    }),
  ];
  const enter = oneOf(st.labelEnter, ['pop', 'fade', 'drop', 'rise'] as const, 'pop');
  const loop = oneOf(st.labelLoop, ['none', 'bob', 'pulse', 'sway'] as const, 'bob');
  hs.forEach((h, i) => {
    const card = h.cardImage >= 0 && assetIds[h.cardImage] ? assetIds[h.cardImage] : '';
    objects.push(normalizeObject({
      id: newId('lb'), name: `${h.name_zh || `地点${i + 1}`} 标签`, type: 'label', position: uvToPos(scene, h.u, h.v),
      scale: [0.2, 0.2, 0.2], billboard: true, list: true, anim: { enter, delay: r3(0.8 + i * 0.1), duration: 0.55, loop, speed: 1, amp: 1 },
      click: { action: 'card', card, spot: `sp${i + 1}`, targets: [], url: '' },
    }));
  });
  (plan.standees || []).slice(0, 6).forEach((sd, i) => {
    const idx = Number(sd.image);
    const aid = assetIds[idx];
    if (!aid || idx === tIdx) return;
    const a = assets[aid];
    const s = Math.max(0.08, Math.min(0.5, Number(sd.size) || 0.25));
    const [x, y] = uvToPos(scene, pick01(sd.u, 0.5), pick01(sd.v, 0.5));
    objects.push(normalizeObject({
      id: newId('img'), name: a.name, type: 'image', asset: aid, position: [x, y, r3((s * a.h) / Math.max(1, a.w) / 2)], rotation: [90, 0, 0], scale: [s, s, s], list: false,
      anim: { enter: 'unfold', delay: r3(0.5 + i * 0.15), duration: 0.8, loop: 'none', speed: 1, amp: 1 }, click: { action: 'none' },
    }));
  });
  const used = new Set(objects.flatMap((o) => [o.asset, o.click.card]));
  const unused = assetIds.filter((id) => !used.has(id)).length;
  if (unused) notes.push(`有 ${unused} 张图片还没用上，可以从左侧素材库拖进画面`);
  scene = { ...scene, objects };
  const saved = await api.saveScene(scene);
  return { scene: saved, notes };
}

/** 一步到位（旧用法）：先出方案再搭建 */
export async function generateWork(cfg: ModelConfig, input: { prompt: string; images: AgentImage[]; langs: LangKey[]; project?: string; signal?: AbortSignal }, onProgress: (p: Progress) => void) {
  const plan = await planWork(cfg, input, onProgress);
  return buildWork(cfg, { ...input, plan }, onProgress);
}
