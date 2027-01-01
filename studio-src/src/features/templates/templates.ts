import type { Scene } from '@/types/scene';
import { normalizeScene } from '@/features/scene/normalize';
import { assetBase } from '@/config/env';
import { CHUANCUN_COVER } from './covers';
import { faceGuideImage } from '@/features/guide/faceGuide';

export interface TemplateDef {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  cover: string;
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: 'chuancun',
    title: '川村村街导览',
    summary: '扫描村庄海报，地图旋转浮起，8 个地标可点开卡片，配中英法葡阿五种语言讲解。',
    tags: ['文旅导览', '五种语言', '卡片弹出'],
    cover: CHUANCUN_COVER,
  },
  {
    id: 'test',
    title: '功能测试场景',
    summary: '基于川村导览，预先放好六种事件、问答、表单、倒计时、场景跳转和分组，打开就能对照测试清单逐项测。',
    tags: ['测试用', '事件', '互动组件'],
    cover: CHUANCUN_COVER,
  },
  {
    id: 'face',
    title: '人脸贴纸',
    summary: '打开前置相机，皇冠和墨镜戴到脸上，点文字换造型，一键拍照分享。',
    tags: ['人脸 AR', '拍照分享'],
    cover: '',
  },
  {
    id: 'blank',
    title: '空白场景',
    summary: '从一张识别图开始，自己摆放图片和文字标签，也可以让 Agent 帮你搭。',
    tags: ['自由创作'],
    cover: '',
  },
];

let seed: Promise<Scene> | null = null;
/** 读取模板场景（每次返回一份新的副本） */
export async function loadTemplateScene(id: string): Promise<Scene> {
  if (id === 'chuancun') {
    if (!seed) {
      seed = fetch(assetBase('demo/scene.seed.json'))
        .then((r) => {
          if (!r.ok) throw new Error('模板加载失败');
          return r.json();
        })
        .then((j) => normalizeScene(j));
      seed.catch(() => {
        seed = null;
      });
    }
    const s = await seed;
    return JSON.parse(JSON.stringify(s)) as Scene;
  }
  if (id === 'face') return faceTemplate();
  if (id === 'test') return testTemplate(await loadTemplateScene('chuancun'));
  return normalizeScene({ settings: { name: '未命名作品', printWidth: 0.6 } });
}

/** 用 emoji 画一张透明 PNG 当贴纸 */
function emojiPng(ch: string, size = 360) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${Math.round(size * 0.82)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.fillText(ch, size / 2, size / 2 + size * 0.04);
  return c.toDataURL('image/png');
}

function faceTemplate(): Scene {
  const crown = emojiPng('👑'), glasses = emojiPng('🕶️');
  return normalizeScene({
    settings: {
      name: '新年人脸贴纸', printWidth: 0.15, track: 'face', space: false, photo: true, langs: ['zh', 'en'],
      landing: { enabled: true, title: '新年人脸贴纸', subtitle: '戴上皇冠和墨镜，拍张照分享给朋友', button: '打开前置相机', theme: '#e8590c', bg: '' },
    },
    assets: {
      face_guide: { name: '人脸参考', src: faceGuideImage(), w: 600, h: 600, hash: 'face_guide_v1', kind: 'image' },
      crown: { name: '皇冠', src: crown, w: 360, h: 360, hash: 'tpl_crown', kind: 'image' },
      glasses: { name: '墨镜', src: glasses, w: 360, h: 360, hash: 'tpl_glasses', kind: 'image' },
    },
    target: { asset: 'face_guide' },
    narration: {
      intro: 'intro',
      spots: [
        {
          id: 'intro', icon: '🎉', color: '#e8590c',
          name: { zh: '新年快乐', en: 'Happy New Year', fr: 'Bonne année', pt: 'Feliz Ano Novo', ar: 'سنة جديدة سعيدة' },
          text: {
            zh: '新年快乐！皇冠和墨镜已经戴好啦。点一下下面的文字可以摘掉或戴上墨镜，再点左下角的按钮拍张照分享给朋友吧。',
            en: 'Happy New Year! Your crown and sunglasses are on. Tap the text below to take the sunglasses off or put them back, then tap the shutter to take a photo and share it.',
            fr: 'Bonne année ! Votre couronne et vos lunettes sont en place. Touchez le texte pour enlever ou remettre les lunettes, puis prenez une photo à partager.',
            pt: 'Feliz Ano Novo! A coroa e os óculos já estão colocados. Toque no texto para tirar ou pôr os óculos e depois tire uma foto para partilhar.',
            ar: 'سنة جديدة سعيدة! التاج والنظارة على وجهك الآن. اضغط على النص لنزع النظارة أو إعادتها، ثم التقط صورة وشاركها مع أصدقائك.',
          },
        },
      ],
    },
    objects: [
      { id: 'crown', name: '皇冠', type: 'image', asset: 'crown', position: [0, 0.78, 0.05], rotation: [0, 0, 0], scale: [0.62, 0.62, 0.62], list: false, anim: { enter: 'drop', delay: 0.2, duration: 0.7, loop: 'sway', speed: 0.8, amp: 0.4 } },
      { id: 'glasses', name: '墨镜', type: 'image', asset: 'glasses', position: [0, 0.2, 0.55], rotation: [0, 0, 0], scale: [0.78, 0.78, 0.78], list: false, anim: { enter: 'pop', delay: 0.5, duration: 0.5, loop: 'none' } },
      { id: 'lb_ny', name: '新年快乐 标签', type: 'label', text: {}, position: [0, -0.9, 0.4], rotation: [0, 0, 0], scale: [0.5, 0.5, 0.5], list: true, anim: { enter: 'pop', delay: 0.9, duration: 0.55, loop: 'pulse' }, click: { action: 'toggle', spot: 'intro', targets: ['glasses'] } },
    ],
  });
}

/* ---------- 功能测试场景：在川村导览上挂好各种事件和互动组件 ---------- */
const W0 = { title: '', options: [] as string[], answer: -1, seconds: 10, fields: [] as string[], done: '' };
const act = (p: Record<string, unknown>) => ({ action: 'none', card: '', spot: '', targets: [] as string[], url: '', sound: '', widget: { ...W0 }, goto: '', ...p });
const ev = (id: string, on: string, after: number, d: Record<string, unknown>, when = '') => ({ id, on, after, when, do: act(d) });
const tag = (id: string, zh: string, en: string, pos: [number, number, number], click: Record<string, unknown>, note: string, extra: Record<string, unknown> = {}) => ({
  id, name: zh, type: 'label', text: { zh, en }, icon: '', color: '#e8590c', billboard: true, list: true, group: '功能测试', note,
  position: pos, rotation: [0, 0, 0], scale: [0.16, 0.16, 0.16],
  anim: { enter: 'pop', delay: 1.2, duration: 0.5, loop: 'none', speed: 1, amp: 1 }, click: act(click), ...extra,
});

function testTemplate(base: Scene): Scene {
  const s = JSON.parse(JSON.stringify(base)) as Scene;
  s.settings.name = '功能测试场景';
  s.settings.langs = ['zh', 'en'];
  const find = (id: string) => s.objects.find((o) => o.id === id) as unknown as Record<string, unknown> | undefined;

  // 1 识别成功时 → 村史馆标签闪一下
  const a = find('lb_cunshiguan');
  if (a) { a.events = [ev('t1', 'found', 0, { action: 'highlight' })]; a.note = '测试 2.8-1：识别成功时闪烁提醒'; }
  // 2 延时 3 秒 → 村民广场弹卡片
  const b = find('lb_guangchang');
  if (b) { b.events = [ev('t2', 'delay', 3, { action: 'card', card: 'card_guangchang', spot: 'guangchang' })]; b.note = '测试 2.8-2：识别 3 秒后自动弹卡片'; }
  // 3 点击追加动作 → 民宿点击后显示彩蛋
  const c = find('lb_minsu');
  if (c) { c.events = [ev('t3', 'click', 0, { action: 'show', targets: ['t_egg'] })]; c.note = '测试 2.8-3：点击后追加显示「隐藏彩蛋」'; }
  // 4 开场讲解结束 → 村街闪一下
  const d = find('lb_cunjie');
  if (d) { d.events = [ev('t4', 'narrEnd', 0, { action: 'highlight' }, 'intro')]; d.note = '测试：开场讲解播完后闪烁（手机上测）'; }
  // 5 底图出场动画结束 → 服务中心闪一下；离开画面 → 停止讲解
  const m = find('map');
  if (m) {
    m.events = [ev('t5', 'animEnd', 0, { action: 'highlight', targets: ['lb_fuwuzhongxin'] }), ev('t6', 'lost', 0, { action: 'stop' })];
    m.note = '测试 2.8-4：出场动画结束后提醒服务中心；离开画面时停止讲解';
    m.locked = true;
  }

  (s.objects as unknown as Record<string, unknown>[]).push(
    tag('t_egg', '隐藏彩蛋', 'Easter egg', [0.32, -0.18, 0.16], {}, '初始隐藏，点「民宿」后出现', { visible: false, list: false, anim: { enter: 'pop', delay: 0, duration: 0.5, loop: 'pulse', speed: 1, amp: 1 } }),
    tag('t_quiz', '答题挑战', 'Quiz', [-0.34, -0.36, 0.12], {
      action: 'quiz', widget: { ...W0, title: '村口牌坊建于哪个朝代？', options: ['明代', '清代', '民国'], answer: 1, done: '答对了！牌坊建于清代' },
    }, '测试 3.4-1：问答'),
    tag('t_form', '领取纪念品', 'Get a gift', [-0.12, -0.36, 0.12], {
      action: 'form', widget: { ...W0, title: '留下联系方式领取纪念品', fields: ['姓名', '手机号'], done: '提交成功，谢谢参与' },
    }, '测试 3.4-2：留资表单'),
    tag('t_timer', '限时挑战', 'Timed challenge', [0.1, -0.36, 0.12], {
      action: 'countdown', widget: { ...W0, title: '10 秒内找到图书馆', seconds: 10, done: '时间到！' },
    }, '测试 3.4-3：倒计时，结束后显示「挑战完成」', { events: [ev('t7', 'animEnd', 0, { action: 'show', targets: ['t_done'] })] }),
    tag('t_done', '挑战完成', 'Done', [0.1, -0.22, 0.16], {}, '初始隐藏，倒计时结束后出现', { visible: false, list: false }),
    tag('t_goto', '跳转到川村导览', 'Go to Chuancun', [0.32, -0.36, 0.12], { action: 'goto', goto: 'chuancun' }, '测试 3.5：场景跳转（跳到已发布的川村导览）'),
  );
  return normalizeScene(s);
}
