import type { Scene } from '@/types/scene';
import { normalizeScene } from '@/features/scene/normalize';
import { assetBase } from '@/config/env';
import { CHUANCUN_COVER } from './covers';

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
  return normalizeScene({ settings: { name: '未命名作品', printWidth: 0.6 } });
}
