import type { Scene } from '@/types/scene';
import { normalizeScene } from '@/features/scene/normalize';
import { assetBase } from '@/config/env';
import { CHUANCUN_COVER } from './covers';
import { faceGuideImage } from '@/features/guide/face';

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
