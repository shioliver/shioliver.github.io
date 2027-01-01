/* 编辑 Agent：用自然语言修改当前场景。在场景副本上执行工具，结果整体交给编辑器（可撤销） */
import type { LangKey, Scene, SceneObject, Vec3 } from '@/types/scene';
import { LANG_KEYS } from '@/types/scene';
import { normalizeObject, newId } from '@/features/scene/normalize';
import { findSpot } from '@/features/scene/runtime';
import { EFFECT_LABELS, LANG_NAMES } from '@/features/scene/constants';
import { chat, chatStreamTools, type ChatMessage, type ContentPart } from './llm';
import type { ModelConfig } from './modelStore';
import { EDIT_SYSTEM, EDIT_TOOLS } from './prompts';
import { r3, sceneDigest, SPOT_COLORS, targetAspect, uvToPos } from './sceneMath';
import { modelImage } from './images';

type Args = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
const ENTERS = ['none', 'fade', 'pop', 'rise', 'drop', 'spin', 'unfold'];
const LOOPS = ['none', 'bob', 'spin', 'pulse', 'sway'];
const ACTIONS = ['none', 'card', 'narrate', 'show', 'hide', 'toggle', 'link', 'sound', 'quiz', 'form', 'countdown', 'goto'];
const HEX = /^#[0-9a-f]{6}$/i;
const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
function widgetOf(w: unknown, prev?: SceneObject['click']['widget']) {
  const x = (w && typeof w === 'object' ? w : {}) as Args;
  const base = prev || { title: '', options: [], answer: -1, seconds: 10, fields: [], done: '' };
  return {
    title: typeof x.title === 'string' ? x.title : base.title,
    options: Array.isArray(x.options) ? x.options.map(String).slice(0, 6) : base.options,
    answer: Number.isInteger(x.answer) ? (x.answer as number) : base.answer,
    seconds: num(x.seconds) !== undefined ? Math.max(1, Math.min(3600, Math.round(num(x.seconds) as number))) : base.seconds,
    fields: Array.isArray(x.fields) ? x.fields.map(String).slice(0, 6) : base.fields,
    done: typeof x.done === 'string' ? x.done : base.done,
  };
}
const FX = ['snow', 'petals', 'sparkle', 'confetti', 'fireworks', 'ring', 'beam'];

function findObj(scene: Scene, ref: unknown): SceneObject | undefined {
  const r = String(ref || '').trim();
  if (!r) return undefined;
  return (
    scene.objects.find((o) => o.id === r) ||
    scene.objects.find((o) => o.name === r) ||
    scene.objects.find((o) => o.name.includes(r) || (o.text.zh || '').includes(r) || (findSpot(scene, o.click.spot)?.name.zh || '') === r)
  );
}
function findSpotRef(scene: Scene, ref: unknown) {
  const r = String(ref || '').trim();
  if (!r) return undefined;
  return scene.narration.spots.find((s) => s.id === r) || scene.narration.spots.find((s) => s.name.zh === r) || scene.narration.spots.find((s) => (s.name.zh || '').includes(r));
}
function findAsset(scene: Scene, ref: unknown) {
  const r = String(ref || '').trim();
  return scene.assets[r] || Object.values(scene.assets).find((a) => a.name === r || a.name.includes(r));
}

export function runTool(scene: Scene, name: string, a: Args): string {
  const ar = targetAspect(scene);
  if (name === 'update_object') {
    const o = findObj(scene, a.object);
    if (!o) return `没有找到物体「${String(a.object)}」`;
    const u = num(a.u), v = num(a.v), h = num(a.height), s = num(a.scale);
    if (u !== undefined) o.position[0] = r3(u - 0.5);
    if (v !== undefined) o.position[1] = r3((0.5 - v) * ar);
    if (h !== undefined) o.position[2] = r3(h);
    if (s !== undefined && s > 0) o.scale = [r3(s), r3(s), r3(s)];
    if (num(a.rotationX) !== undefined) o.rotation[0] = num(a.rotationX) as number;
    if (num(a.rotationZ) !== undefined) o.rotation[2] = num(a.rotationZ) as number;
    if (str(a.name)) o.name = a.name as string;
    if (typeof a.note === 'string') o.note = a.note;
    if (str(a.label_zh)) o.text = { ...o.text, zh: a.label_zh as string };
    if (str(a.icon)) o.icon = a.icon as string;
    if (str(a.enter) && ENTERS.includes(a.enter as string)) o.anim.enter = a.enter as SceneObject['anim']['enter'];
    if (str(a.loop) && LOOPS.includes(a.loop as string)) o.anim.loop = a.loop as SceneObject['anim']['loop'];
    if (num(a.delay) !== undefined) o.anim.delay = Math.max(0, num(a.delay) as number);
    if (num(a.duration) !== undefined) o.anim.duration = Math.max(0.1, num(a.duration) as number);
    if (num(a.speed) !== undefined) o.anim.speed = Math.max(0.1, num(a.speed) as number);
    if (typeof a.visible === 'boolean') o.visible = a.visible;
    if (num(a.opacity) !== undefined) o.opacity = Math.max(0, Math.min(1, num(a.opacity) as number));
    if (str(a.color) && /^#[0-9a-f]{6}$/i.test(a.color as string)) o.color = a.color as string;
    if (str(a.click) && ACTIONS.includes(a.click as string)) o.click.action = a.click as SceneObject['click']['action'];
    if (typeof a.card === 'string') o.click.card = a.card ? findAsset(scene, a.card)?.id || o.click.card : '';
    if (str(a.spot)) o.click.spot = findSpotRef(scene, a.spot)?.id || o.click.spot;
    if (Array.isArray(a.targets)) o.click.targets = a.targets.map((t) => findObj(scene, t)?.id).filter((x): x is string => !!x);
    if (str(a.url)) o.click.url = a.url as string;
    if (str(a.sound)) o.click.sound = findAsset(scene, a.sound)?.id || o.click.sound;
    if (typeof a.videoLoop === 'boolean') o.media.loop = a.videoLoop;
    if (typeof a.videoMuted === 'boolean') o.media.muted = a.videoMuted;
    if (typeof a.chroma === 'string') o.media.chroma = HEX.test(a.chroma) ? a.chroma : '';
    if (typeof a.modelAnim === 'boolean') o.media.modelAnim = a.modelAnim;
    if (a.alphaPack === 'none' || a.alphaPack === 'side' || a.alphaPack === 'stack') o.media.alphaPack = a.alphaPack;
    if (typeof a.tint === 'string') o.media.tint = HEX.test(a.tint) ? a.tint : '';
    if (Number.isInteger(a.clip)) o.media.clip = a.clip as number;
    if (typeof a.shadow === 'boolean') o.media.shadow = a.shadow;
    if (typeof a.gesture === 'boolean') o.media.gesture = a.gesture;
    if (a.widget !== undefined) o.click.widget = widgetOf(a.widget, o.click.widget);
    if (typeof a.goto === 'string') o.click.goto = a.goto;
    if (str(a.effectPreset) && FX.includes(a.effectPreset as string)) o.fx.preset = a.effectPreset as SceneObject['fx']['preset'];
    if (str(a.effectColor) && HEX.test(a.effectColor as string)) o.fx.color = a.effectColor as string;
    if (num(a.effectCount) !== undefined) o.fx.count = Math.max(10, Math.min(400, Math.round(num(a.effectCount) as number)));
    if (num(a.effectSize) !== undefined) o.fx.size = Math.max(0.2, Math.min(4, num(a.effectSize) as number));
    if (num(a.effectSpeed) !== undefined) o.fx.speed = Math.max(0.1, Math.min(4, num(a.effectSpeed) as number));
    return `已修改「${o.name}」`;
  }
  if (name === 'add_label') {
    const label = str(a.label_zh) || '新标签';
    const spotId = newId('sp');
    scene.narration.spots.push({ id: spotId, icon: str(a.icon) || '📍', color: SPOT_COLORS[scene.narration.spots.length % SPOT_COLORS.length], name: { zh: label }, text: { zh: str(a.narration_zh) || '' } });
    const card = findAsset(scene, a.card);
    const o = normalizeObject({
      id: newId('lb'), name: `${label} 标签`, type: 'label', position: uvToPos(scene, num(a.u) ?? 0.5, num(a.v) ?? 0.5), scale: [0.2, 0.2, 0.2], billboard: true, list: true,
      anim: { enter: 'pop', delay: 0.6, duration: 0.55, loop: 'bob', speed: 1, amp: 1 },
      click: { action: card ? 'card' : 'narrate', card: card?.id || '', spot: spotId, targets: [], url: '' },
    });
    scene.objects.push(o);
    return `已新增标签「${label}」（${o.id}），讲解 ${spotId}`;
  }
  if (name === 'add_image') {
    const asset = findAsset(scene, a.asset);
    if (!asset) return `没有找到素材「${String(a.asset)}」`;
    const s = Math.max(0.05, Math.min(1, num(a.scale) ?? 0.3));
    const standing = a.standing !== false;
    const [x, y] = uvToPos(scene, num(a.u) ?? 0.5, num(a.v) ?? 0.5);
    const o = normalizeObject({
      id: newId('img'), name: asset.name, type: 'image', asset: asset.id, position: [x, y, standing ? r3((s * asset.h) / Math.max(1, asset.w) / 2) : 0.01],
      rotation: [standing ? 90 : 0, 0, 0], scale: [s, s, s], list: false, anim: { enter: standing ? 'unfold' : 'fade', delay: 0.4, duration: 0.8, loop: 'none', speed: 1, amp: 1 }, click: { action: 'none' },
    });
    scene.objects.push(o);
    return `已放入「${asset.name}」（${o.id}）`;
  }
  if (name === 'remove_object') {
    const o = findObj(scene, a.object);
    if (!o) return `没有找到物体「${String(a.object)}」`;
    scene.objects = scene.objects.filter((x) => x.id !== o.id);
    scene.objects.forEach((x) => {
      x.click.targets = x.click.targets.filter((t) => t !== o.id);
    });
    return `已删除「${o.name}」`;
  }
  if (name === 'set_narration') {
    const s = findSpotRef(scene, a.spot);
    if (!s) return `没有找到讲解「${String(a.spot)}」`;
    const nm = (a.name || {}) as Args, tx = (a.text || {}) as Args;
    LANG_KEYS.forEach((k) => {
      if (str(nm[k])) s.name[k] = nm[k] as string;
      if (str(tx[k])) s.text[k] = tx[k] as string;
    });
    if (a.makeIntro === true) scene.narration.intro = s.id;
    return `已更新讲解「${s.name.zh || s.id}」`;
  }
  if (name === 'add_media') {
    const asset = findAsset(scene, a.asset);
    if (!asset) return `没有找到素材「${String(a.asset)}」`;
    const kind = asset.kind || 'image';
    if (kind === 'audio') {
      scene.settings.bgm = asset.id;
      return `已把「${asset.name}」设为背景音乐`;
    }
    const s = Math.max(0.05, Math.min(1, num(a.scale) ?? (kind === 'model' ? 0.35 : 0.4)));
    const [x, y] = uvToPos(scene, num(a.u) ?? 0.5, num(a.v) ?? 0.5);
    const asp = asset.w ? asset.h / asset.w : 1;
    const o = normalizeObject({
      id: newId(kind === 'model' ? 'mdl' : kind === 'video' ? 'vid' : kind === 'gif' ? 'gif' : 'img'), name: asset.name, type: kind, asset: asset.id,
      position: [x, y, num(a.height) ?? (kind === 'model' ? 0 : r3((s * asp) / 2))], rotation: [90, 0, 0], scale: [s, s, s], list: false,
      anim: { enter: kind === 'model' ? 'pop' : 'unfold', delay: 0.4, duration: 0.8, loop: 'none', speed: 1, amp: 1 }, click: { action: 'none' },
    });
    scene.objects.push(o);
    return `已放入${kind === 'model' ? '模型' : kind === 'video' ? '视频' : kind === 'gif' ? '动图' : '图片'}「${asset.name}」（${o.id}）`;
  }
  if (name === 'add_effect') {
    const preset = (FX.includes(String(a.preset)) ? a.preset : 'sparkle') as SceneObject['fx']['preset'];
    const s = Math.max(0.1, Math.min(2, num(a.scale) ?? (preset === 'ring' || preset === 'beam' ? 0.5 : 1)));
    const [x, y] = uvToPos(scene, num(a.u) ?? 0.5, num(a.v) ?? 0.5);
    const o = normalizeObject({
      id: newId('fx'), name: EFFECT_LABELS[preset], type: 'effect', position: [x, y, 0], rotation: [0, 0, 0], scale: [s, s, s], list: false,
      fx: { preset, color: str(a.color) && HEX.test(a.color as string) ? a.color : undefined, count: num(a.count) },
      anim: { enter: 'fade', delay: 0.2, duration: 0.8, loop: 'none', speed: 1, amp: 1 }, click: { action: 'none' },
    });
    scene.objects.push(o);
    return `已添加特效「${EFFECT_LABELS[preset]}」（${o.id}）`;
  }
  if (name === 'set_events') {
    const o = findObj(scene, a.object);
    if (!o) return `没有找到物体「${String(a.object)}」`;
    const list = Array.isArray(a.events) ? (a.events as Args[]) : [];
    const ON = ['found', 'delay', 'click', 'animEnd', 'narrEnd', 'lost'];
    const ACT = ['card', 'narrate', 'show', 'hide', 'toggle', 'highlight', 'replay', 'sound', 'stop', 'link', 'quiz', 'form', 'countdown', 'goto'];
    o.events = list.slice(0, 20).map((e) => ({
      id: newId('ev'),
      on: (ON.includes(String(e.on)) ? e.on : 'found') as SceneObject['events'][number]['on'],
      after: Math.max(0, num(e.after) ?? (e.on === 'delay' ? 2 : 0)),
      when: str(e.when) ? findSpotRef(scene, e.when)?.id || '' : '',
      do: {
        action: (ACT.includes(String(e.action)) ? e.action : 'highlight') as SceneObject['click']['action'],
        card: str(e.card) ? findAsset(scene, e.card)?.id || '' : '',
        spot: str(e.spot) ? findSpotRef(scene, e.spot)?.id || '' : '',
        targets: Array.isArray(e.targets) ? e.targets.map((t) => findObj(scene, t)?.id).filter((x): x is string => !!x) : [],
        url: str(e.url) || '',
        sound: str(e.sound) ? findAsset(scene, e.sound)?.id || '' : '',
        widget: widgetOf(e.widget), goto: str(e.goto) || '',
      },
    }));
    return o.events.length ? `已给「${o.name}」设置 ${o.events.length} 个自动事件` : `已清除「${o.name}」的自动事件`;
  }
  if (name === 'set_layers') {
    const list = (Array.isArray(a.objects) ? a.objects : []).map((r) => findObj(scene, r)).filter((x): x is SceneObject => !!x);
    if (!list.length) return '没有找到要设置的物体';
    list.forEach((o) => {
      if (typeof a.locked === 'boolean') o.locked = a.locked;
      if (typeof a.hidden === 'boolean') o.hidden = a.hidden;
      if (typeof a.group === 'string') o.group = a.group.trim();
    });
    const what = [typeof a.locked === 'boolean' ? (a.locked ? '锁定' : '解锁') : '', typeof a.hidden === 'boolean' ? (a.hidden ? '编辑器中隐藏' : '显示') : '', typeof a.group === 'string' ? (a.group ? `放进分组「${a.group}」` : '取消分组') : ''].filter(Boolean).join('、');
    return `已${what || '设置'} ${list.length} 个物体`;
  }
  if (name === 'set_share') {
    const sh = scene.settings.share, ac = scene.settings.access;
    if (typeof a.title === 'string') sh.title = a.title;
    if (typeof a.desc === 'string') sh.desc = a.desc;
    if (typeof a.cover === 'string') sh.cover = a.cover ? findAsset(scene, a.cover)?.id || sh.cover : '';
    if (typeof a.start === 'string') ac.start = DT.test(a.start) ? a.start : '';
    if (typeof a.end === 'string') ac.end = DT.test(a.end) ? a.end : '';
    if (typeof a.endText === 'string') ac.endText = a.endText;
    return '已更新分享卡片和活动时间（修改后要重新发布才生效）';
  }
  if (name === 'set_keyframes') {
    const o = findObj(scene, a.object);
    if (!o) return `没有找到物体「${String(a.object)}」`;
    const frames = Array.isArray(a.frames) ? (a.frames as Args[]) : [];
    let prev = { position: [...o.position] as Vec3, rotation: [...o.rotation] as Vec3, scale: [...o.scale] as Vec3 };
    o.keyframes = frames
      .filter((f) => (num(f.t) ?? 0) > 0)
      .sort((p, q) => (num(p.t) ?? 0) - (num(q.t) ?? 0))
      .slice(0, 20)
      .map((f) => {
        const pos = [...prev.position] as Vec3, rot = [...prev.rotation] as Vec3;
        if (num(f.u) !== undefined) pos[0] = r3((num(f.u) as number) - 0.5);
        if (num(f.v) !== undefined) pos[1] = r3((0.5 - (num(f.v) as number)) * ar);
        if (num(f.height) !== undefined) pos[2] = r3(num(f.height) as number);
        if (num(f.rotationX) !== undefined) rot[0] = num(f.rotationX) as number;
        if (num(f.rotationY) !== undefined) rot[1] = num(f.rotationY) as number;
        if (num(f.rotationZ) !== undefined) rot[2] = num(f.rotationZ) as number;
        const sc = num(f.scale) !== undefined && (num(f.scale) as number) > 0 ? ([r3(num(f.scale) as number), r3(num(f.scale) as number), r3(num(f.scale) as number)] as Vec3) : ([...prev.scale] as Vec3);
        prev = { position: pos, rotation: rot, scale: sc };
        return { t: Math.round((num(f.t) as number) * 100) / 100, position: pos, rotation: rot, scale: sc };
      });
    if (typeof a.loop === 'boolean') o.kfLoop = a.loop;
    return o.keyframes.length ? `已给「${o.name}」设置 ${o.keyframes.length} 个关键帧` : `已清除「${o.name}」的关键帧`;
  }
  if (name === 'set_experience') {
    const L = scene.settings.landing;
    if (typeof a.landingEnabled === 'boolean') L.enabled = a.landingEnabled;
    if (typeof a.landingTitle === 'string') { L.title = a.landingTitle; L.enabled = true; }
    if (typeof a.landingSubtitle === 'string') { L.subtitle = a.landingSubtitle; L.enabled = true; }
    if (typeof a.landingButton === 'string') { L.button = a.landingButton; L.enabled = true; }
    if (str(a.theme) && HEX.test(a.theme as string)) L.theme = a.theme as string;
    if (typeof a.landingBg === 'string') L.bg = a.landingBg ? findAsset(scene, a.landingBg)?.id || L.bg : '';
    if (typeof a.bgm === 'string') {
      const m = a.bgm ? findAsset(scene, a.bgm) : undefined;
      if (a.bgm && (!m || m.kind !== 'audio')) return `没有找到音频「${a.bgm}」`;
      scene.settings.bgm = m?.id || '';
    }
    if (typeof a.photo === 'boolean') scene.settings.photo = a.photo;
    if (typeof a.space === 'boolean') scene.settings.space = a.space;
    return '已更新体验设置（落地页 / 音乐 / 拍照）';
  }
  if (name === 'set_title') {
    if (str(a.title)) scene.settings.name = a.title as string;
    return `作品名称改为「${scene.settings.name}」`;
  }
  return `未知工具 ${name}`;
}

export interface AgentTurn { role: 'user' | 'agent'; text: string; changes?: string[]; steps?: string[]; error?: boolean }
const TOOL_NAMES: Record<string, string> = { update_object: '修改物体', add_label: '新增标签', add_image: '放入图片', add_media: '放入媒体', remove_object: '删除物体', set_narration: '修改讲解', set_title: '修改名称', set_keyframes: '设置关键帧', set_experience: '设置落地页 / 音乐', add_effect: '添加特效', set_events: '设置事件', set_layers: '设置图层', set_share: '设置分享' };

export interface EditResult {
  scene: Scene;
  reply: string;
  changes: string[];
  /** 新增、删除、修改过的物体 */
  added: string[];
  removed: string[];
  changed: string[];
  /** 讲解、作品设置是否改过 */
  other: string[];
}

/** 比较修改前后的场景，列出改了哪些物体 */
export function summarizeEdit(before: Scene, after: Scene) {
  const mb = new Map(before.objects.map((o) => [o.id, JSON.stringify(o)]));
  const ma = new Map(after.objects.map((o) => [o.id, JSON.stringify(o)]));
  const added = after.objects.filter((o) => !mb.has(o.id)).map((o) => o.id);
  const removed = before.objects.filter((o) => !ma.has(o.id)).map((o) => o.name);
  const changed = after.objects.filter((o) => mb.has(o.id) && mb.get(o.id) !== ma.get(o.id)).map((o) => o.id);
  const other: string[] = [];
  if (JSON.stringify(before.narration) !== JSON.stringify(after.narration)) other.push('讲解');
  if (JSON.stringify(before.settings) !== JSON.stringify(after.settings)) other.push('作品设置');
  if (before.objects.map((o) => o.id).join() !== after.objects.map((o) => o.id).join() && !added.length && !removed.length) other.push('图层顺序');
  return { added, removed, changed, other };
}

export async function runEditAgent(
  cfg: ModelConfig, scene: Scene, langs: LangKey[], history: AgentTurn[], userText: string, selectedName?: string,
  onStep?: (s: string) => void,
  opts: { onDelta?: (t: string) => void; signal?: AbortSignal; stream?: boolean } = {},
): Promise<EditResult> {
  const work: Scene = JSON.parse(JSON.stringify(scene));
  const system = `${EDIT_SYSTEM}\n\n作品的讲解语言：${langs.map((l) => LANG_NAMES[l]).join('、')}。${selectedName ? `用户当前选中的物体：「${selectedName}」，用户说“它”“这个”时指它。` : ''}\n当前场景（JSON）：\n${sceneDigest(work)}`;
  const messages: ChatMessage[] = [{ role: 'system', content: system }];
  history.filter((t) => !t.error).slice(-6).forEach((t) => messages.push({ role: t.role === 'user' ? 'user' : 'assistant', content: t.text }));
  const userContent: ContentPart[] = [{ type: 'text', text: userText }];
  const ta = work.assets[work.target.asset];
  if (cfg.vision && ta) {
    try {
      userContent.push({ type: 'text', text: '识别图：' }, { type: 'image_url', image_url: { url: await modelImage(ta.src, 768), detail: 'high' } });
    } catch {
      /* 图片读不到就只用文字 */
    }
  }
  messages.push({ role: 'user', content: userContent });
  const changes: string[] = [];
  let reply = '';
  onStep?.(cfg.vision && ta ? '读取当前场景和识别图' : '读取当前场景');
  for (let round = 0; round < 6; round++) {
    onStep?.(round === 0 ? '思考要怎么改' : `检查结果，继续第 ${round + 1} 轮`);
    if (opts.signal?.aborted) throw new Error('已停止');
    const res = opts.stream === false
      ? await chat(cfg, { messages, tools: EDIT_TOOLS, maxTokens: 4096, signal: opts.signal })
      : await chatStreamTools(cfg, { messages, tools: EDIT_TOOLS, maxTokens: 4096, signal: opts.signal }, (d) => opts.onDelta?.(d));
    if (res.content.trim() && res.toolCalls.length) opts.onDelta?.('\n');
    if (res.content.trim()) reply = res.content.trim();
    if (!res.toolCalls.length) break;
    if (res.content.trim() && res.toolCalls.length) onStep?.('想法：' + res.content.trim().slice(0, 120));
    messages.push(res.message);
    for (const call of res.toolCalls) {
      let args: Args = {};
      try {
        args = JSON.parse(call.function.arguments || '{}') as Args;
      } catch {
        /* 参数格式错误 */
      }
      const out = runTool(work, call.function.name, args);
      onStep?.(`${TOOL_NAMES[call.function.name] || call.function.name}：${out}`);
      changes.push(out);
      messages.push({ role: 'tool', tool_call_id: call.id, content: out });
    }
  }
  if (!reply) reply = changes.length ? '已按你的要求修改。' : '我没理解要改哪里，可以说得具体一点，比如「把村史馆标签放大一倍」。';
  return { scene: work, reply, changes, ...summarizeEdit(scene, work) };
}
