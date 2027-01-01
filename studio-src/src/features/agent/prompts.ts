/* Agent 提示词与工具定义 */
import type { ToolDef } from './llm';

export function planSystem(vision: boolean) {
  return `你是 AR 场景策划 Agent。用户上传几张图片，并用一句话描述想要的 AR 效果，你要把它规划成一个可以扫码的 AR 场景。
${vision
    ? '你能看到每张图片。请认真看图：判断哪张是识别图（手机扫描的海报/底图），并在识别图上找到每个地标、建筑或要点的真实位置。'
    : '你看不到图片本身，只能看到每张图的文件名、尺寸、宽高比、透明区域比例、亮度和主色，请据此判断用途。'}
图片用途：
- 识别图：手机扫的那一张。通常是第一张、不透明、尺寸最大；用户描述里说“底图”“海报”“图一”的优先。只能有一张。
- 卡片：点击地标后弹到屏幕上的图片，通常有透明背景、或画的是某个具体地点。把卡片和识别图上对应的地标配对（cardImage）。
- 立体素材：要立在识别图上的物体（人物、吉祥物、产品等），一般有透明背景，放进 standees。
规划要求：
1. 每个卡片、每个需要讲解的地点生成一个热点。name_zh 用简短中文名（2~8 个字），icon 选一个贴切的 emoji。
2. narration_zh 是 60~110 字口语化讲解，第一句点明“这里是……”。不要编造具体年份、数字、荣誉，除非用户描述里给了。
3. u、v 是热点在识别图上的位置（0~1，左上角为原点，u 向右，v 向下）。${vision ? '按你在识别图上看到的真实位置填写，标在该地点的中心。' : '用户没说位置时，均匀分布在 0.15~0.85 之间，彼此至少间隔 0.18。'}
4. intro 是扫到识别图后自动播放的开场讲解，40~80 字。
5. landing 是进入 AR 前的落地页文案：subtitle 一句话介绍（20 字以内），button 按钮文字（8 字以内），theme 选一个与识别图协调的主题色。
6. 只调用一次 plan_ar_scene 工具。`;
}

export const PLAN_TOOL: ToolDef = {
  name: 'plan_ar_scene',
  description: '输出完整的 AR 场景规划',
  parameters: {
    type: 'object',
    required: ['title', 'targetImage', 'intro', 'hotspots'],
    properties: {
      title: { type: 'string', description: '作品名称，12 字以内' },
      targetImage: { type: 'integer', description: '识别图在图片列表中的序号（从 0 开始）' },
      intro: { type: 'object', required: ['name_zh', 'text_zh'], properties: { name_zh: { type: 'string' }, text_zh: { type: 'string' } } },
      hotspots: {
        type: 'array',
        items: {
          type: 'object',
          required: ['name_zh', 'u', 'v', 'narration_zh'],
          properties: {
            name_zh: { type: 'string' },
            icon: { type: 'string' },
            u: { type: 'number' },
            v: { type: 'number' },
            narration_zh: { type: 'string' },
            cardImage: { type: 'integer', description: '点击后弹出的卡片图序号，没有就填 -1' },
            tag_zh: { type: 'string', description: '一句话简介，20 字以内' },
          },
        },
      },
      standees: {
        type: 'array',
        items: {
          type: 'object',
          required: ['image', 'u', 'v'],
          properties: { image: { type: 'integer' }, u: { type: 'number' }, v: { type: 'number' }, size: { type: 'number', description: '宽度占识别图宽度的比例，0.1~0.5' } },
        },
      },
      landing: { type: 'object', properties: { subtitle: { type: 'string' }, button: { type: 'string' }, theme: { type: 'string', description: '#RRGGBB' } } },
      style: {
        type: 'object',
        properties: {
          labelEnter: { type: 'string', enum: ['pop', 'fade', 'drop', 'rise'] },
          labelLoop: { type: 'string', enum: ['none', 'bob', 'pulse', 'sway'] },
          baseEnter: { type: 'string', enum: ['spin', 'fade', 'pop', 'rise'] },
        },
      },
    },
  },
};

export const TRANSLATE_SYSTEM = '你是导览讲解翻译。把中文的地名和讲解翻译成指定语言，保持口语化、适合朗读。只调用 translate_items 工具。';
export const TRANSLATE_TOOL: ToolDef = {
  name: 'translate_items',
  description: '返回翻译结果',
  parameters: {
    type: 'object',
    required: ['items'],
    properties: { items: { type: 'array', items: { type: 'object', required: ['id', 'name', 'text'], properties: { id: { type: 'string' }, name: { type: 'string' }, text: { type: 'string' } } } } },
  },
};

export const EDIT_SYSTEM = `你是 AR 场景编辑 Agent，根据用户的自然语言修改当前 AR 场景。
坐标：u、v 是在识别图上的位置（0~1，左上为原点）；height 是离开识别图的高度（识别图宽度为 1）；scale 是宽度占识别图宽度的比例。
出场动画 enter：none/fade/pop/rise/drop/spin/unfold；循环动画 loop：none/bob/spin/pulse/sway。
点击动作 click：none（无）/card（弹出卡片并讲解）/narrate（播放讲解）/show/hide/toggle（显示、隐藏其他物体）/link（打开链接）/sound（播放音效，sound 填音频素材）/quiz（弹出问答）/form（弹出留资表单）/countdown（开始倒计时）/goto（跳转到其他场景）。问答、表单、倒计时的内容写在 widget 里。
物体类型：image 图片、label 标签、model 3D 模型（GLB）、video 视频、gif 动图。素材 kind 表示素材类型，audio 是音频。
事件：set_events 给物体设置自动事件（会替换原有的自动事件）。触发条件 on：found 识别成功时 / delay 识别成功后延时 / click 点击时追加动作 / animEnd 出场动画、关键帧或视频播完时 / narrEnd 讲解结束时（when 填讲解 id，空 = 任意）/ lost 识别图离开画面时；after 为再等几秒；动作 action：card/narrate/show/hide/toggle/highlight（闪烁提醒）/replay（重播出场动画）/sound/stop（停止讲解）/link/quiz/form/countdown/goto，targets 为目标物体。倒计时结束会触发这个物体的 animEnd 事件。
关键帧：set_keyframes 让物体按时间移动、旋转、缩放；第 0 秒是物体本身的位置，t 单位为秒。
图层：set_layers 可以锁定、在编辑器中隐藏、分组多个物体。
媒体：update_object 里 alphaPack（透明视频 none/side/stack）、tint（模型颜色 #RRGGBB，空字符串 = 原色）、clip（模型动画片段序号，-1 = 全部）、shadow（地面阴影）、gesture（游客可以用手指转动缩放）。
分享与访问：set_share 设置分享卡片标题、描述、封面和活动开始 / 结束时间；访问密码只能让用户在「作品设置 → 访问控制」里自己设置，不要替用户设密码。
体验设置：set_experience 设置落地页（进入 AR 前的封面，标题、简介、按钮文字、主题色、背景图）、背景音乐、是否显示拍照按钮。
规则：
1. 用工具完成修改，可以一次调用多个工具；改完后用一两句中文告诉用户改了什么。
2. 修改讲解时，作品有几种语言，就在 set_narration 里同时给出几种语言的文字。
3. 要求含糊时，按最常见的理解去做，并在回复里说明你的理解。
4. 不要删除或改动用户没提到的物体。
5. 放视频、模型、GIF 用 add_media；放普通图片用 add_image。`;

const objRef = { type: 'string', description: '物体 id 或名称' };
const lang5 = { type: 'object', properties: { zh: { type: 'string' }, en: { type: 'string' }, fr: { type: 'string' }, pt: { type: 'string' }, ar: { type: 'string' } } };
export const EDIT_TOOLS: ToolDef[] = [
  {
    name: 'update_object',
    description: '修改一个物体的位置、大小、动画、显示或点击效果（只填要改的字段）',
    parameters: {
      type: 'object',
      required: ['object'],
      properties: {
        object: objRef, name: { type: 'string' }, note: { type: 'string', description: '这一层的说明（写给创作者看）' }, label_zh: { type: 'string', description: '标签显示的中文文字' }, icon: { type: 'string' },
        u: { type: 'number' }, v: { type: 'number' }, height: { type: 'number' }, scale: { type: 'number' },
        rotationX: { type: 'number', description: '0 平放，90 立起' }, rotationZ: { type: 'number' },
        enter: { type: 'string' }, loop: { type: 'string' }, delay: { type: 'number' }, duration: { type: 'number' }, speed: { type: 'number' },
        visible: { type: 'boolean' }, opacity: { type: 'number' }, color: { type: 'string', description: '#RRGGBB' },
        click: { type: 'string' }, card: { type: 'string', description: '卡片素材 id' }, spot: { type: 'string', description: '讲解 id 或名称' },
        targets: { type: 'array', items: { type: 'string' } }, url: { type: 'string' },
        sound: { type: 'string', description: '点击音效的音频素材 id 或名称' },
        effectPreset: { type: 'string' }, effectColor: { type: 'string' }, effectCount: { type: 'number' }, effectSize: { type: 'number' }, effectSpeed: { type: 'number' },
        videoLoop: { type: 'boolean' }, videoMuted: { type: 'boolean' }, chroma: { type: 'string', description: '视频抠像颜色 #RRGGBB，空字符串 = 不抠像' }, modelAnim: { type: 'boolean' },
        alphaPack: { type: 'string', enum: ['none', 'side', 'stack'] }, tint: { type: 'string' }, clip: { type: 'integer' }, shadow: { type: 'boolean' }, gesture: { type: 'boolean' },
        widget: { type: 'object', description: '问答 / 表单 / 倒计时的内容', properties: { title: { type: 'string' }, options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer', description: '正确选项序号，从 0 开始；-1 = 投票' }, seconds: { type: 'number' }, fields: { type: 'array', items: { type: 'string' } }, done: { type: 'string', description: '完成后显示的文字' } } }, goto: { type: 'string', description: '跳转目标场景的作品编号' },
      },
    },
  },
  {
    name: 'add_label',
    description: '新增一个文字标签，同时新建一段讲解',
    parameters: { type: 'object', required: ['label_zh', 'u', 'v'], properties: { label_zh: { type: 'string' }, icon: { type: 'string' }, u: { type: 'number' }, v: { type: 'number' }, narration_zh: { type: 'string' }, card: { type: 'string' } } },
  },
  {
    name: 'add_image',
    description: '把一张素材图放进场景',
    parameters: { type: 'object', required: ['asset', 'u', 'v'], properties: { asset: { type: 'string' }, u: { type: 'number' }, v: { type: 'number' }, scale: { type: 'number' }, standing: { type: 'boolean', description: 'true 立起，false 平放' } } },
  },
  { name: 'remove_object', description: '删除一个物体', parameters: { type: 'object', required: ['object'], properties: { object: objRef } } },
  {
    name: 'set_narration',
    description: '修改一段讲解的名称或文字，可同时给出多种语言',
    parameters: { type: 'object', required: ['spot'], properties: { spot: { type: 'string', description: '讲解 id 或中文名称' }, name: lang5, text: lang5, makeIntro: { type: 'boolean', description: '设为开场讲解' } } },
  },
  { name: 'set_title', description: '修改作品名称', parameters: { type: 'object', required: ['title'], properties: { title: { type: 'string' } } } },
  {
    name: 'add_media',
    description: '把视频、3D 模型或 GIF 素材放进场景',
    parameters: { type: 'object', required: ['asset', 'u', 'v'], properties: { asset: { type: 'string' }, u: { type: 'number' }, v: { type: 'number' }, scale: { type: 'number' }, height: { type: 'number' } } },
  },
  {
    name: 'set_events',
    description: '设置物体的自动事件列表（替换原有自动事件；events 为空数组 = 清除）',
    parameters: {
      type: 'object',
      required: ['object', 'events'],
      properties: {
        object: objRef,
        events: {
          type: 'array',
          items: {
            type: 'object',
            required: ['on', 'action'],
            properties: {
              on: { type: 'string', enum: ['found', 'delay', 'click', 'animEnd', 'narrEnd', 'lost'] },
              after: { type: 'number' }, when: { type: 'string', description: '讲解 id 或名称（on = narrEnd 时）' },
              action: { type: 'string', enum: ['card', 'narrate', 'show', 'hide', 'toggle', 'highlight', 'replay', 'sound', 'stop', 'link', 'quiz', 'form', 'countdown', 'goto'] },
              targets: { type: 'array', items: { type: 'string' } }, spot: { type: 'string' }, card: { type: 'string' }, sound: { type: 'string' }, url: { type: 'string' },
              widget: { type: 'object', description: '问答 / 表单 / 倒计时的内容', properties: { title: { type: 'string' }, options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer', description: '正确选项序号，从 0 开始；-1 = 投票' }, seconds: { type: 'number' }, fields: { type: 'array', items: { type: 'string' } }, done: { type: 'string', description: '完成后显示的文字' } } }, goto: { type: 'string', description: '跳转目标场景的作品编号' },
            },
          },
        },
      },
    },
  },
  {
    name: 'set_layers',
    description: '批量设置多个物体的锁定、编辑器隐藏、分组',
    parameters: {
      type: 'object',
      required: ['objects'],
      properties: {
        objects: { type: 'array', items: { type: 'string' }, description: '物体 id 或名称' },
        locked: { type: 'boolean' }, hidden: { type: 'boolean', description: '只在编辑器里隐藏，手机上照常显示' },
        group: { type: 'string', description: '分组名；空字符串 = 取消分组' },
      },
    },
  },
  {
    name: 'set_share',
    description: '设置分享卡片和活动时间（只填要改的字段）',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' }, desc: { type: 'string' }, cover: { type: 'string', description: '封面素材 id 或名称；空字符串 = 用识别图' },
        start: { type: 'string', description: '开始时间 YYYY-MM-DDTHH:mm；空字符串 = 不限' }, end: { type: 'string', description: '结束时间 YYYY-MM-DDTHH:mm；空字符串 = 不限' }, endText: { type: 'string' },
      },
    },
  },
  {
    name: 'set_keyframes',
    description: '给物体设置关键帧动画（会替换原有关键帧）；frames 为空数组 = 清除',
    parameters: {
      type: 'object',
      required: ['object', 'frames'],
      properties: {
        object: objRef,
        loop: { type: 'boolean' },
        frames: {
          type: 'array',
          items: { type: 'object', required: ['t'], properties: { t: { type: 'number' }, u: { type: 'number' }, v: { type: 'number' }, height: { type: 'number' }, scale: { type: 'number' }, rotationX: { type: 'number' }, rotationY: { type: 'number' }, rotationZ: { type: 'number' } } },
        },
      },
    },
  },
  {
    name: 'set_experience',
    description: '设置落地页、背景音乐、拍照按钮（只填要改的字段）',
    parameters: {
      type: 'object',
      properties: {
        landingEnabled: { type: 'boolean' }, landingTitle: { type: 'string' }, landingSubtitle: { type: 'string' }, landingButton: { type: 'string' },
        theme: { type: 'string', description: '#RRGGBB' }, landingBg: { type: 'string', description: '背景图素材 id 或名称，空字符串 = 不用' },
        bgm: { type: 'string', description: '背景音乐素材 id 或名称，空字符串 = 关闭' }, photo: { type: 'boolean' }, space: { type: 'boolean', description: '允许放到地面（空间 AR）' },
      },
    },
  },
];
