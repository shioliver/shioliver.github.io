/* 体验设置：落地页、背景音乐、拍照分享 */
import { useState } from 'react';
import { useEditorStore } from '@/stores/editor';
import { hashPassword } from '@/lib/versions';
import { sceneLangs } from '@/features/scene/normalize';
import { LANG_NAMES } from '@/features/scene/constants';
import { LANG_KEYS, type LangKey } from '@/types/scene';
import { cn } from '@/lib/utils';
import { faceGuideImage } from '@/features/guide/faceGuide';
import { Input, NativeSelect } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import type { Landing } from '@/types/scene';
import { Row, Section, SwitchRow } from './fields';

export function ExperienceSettings() {
  const scene = useEditorStore((s) => s.scene)!;
  const st = useEditorStore.getState;
  const L = scene.settings.landing;
  const setL = (p: Partial<Landing>) => st().patchSettings({ landing: { ...L, ...p } });
  const audio = Object.values(scene.assets).filter((a) => a.kind === 'audio');
  const images = Object.values(scene.assets).filter((a) => !a.kind || a.kind === 'image');
  function setTrack(track: 'image' | 'face') {
    const s = st().scene;
    if (!s || s.settings.track === track) return;
    if (track === 'face') {
      if (!s.assets.face_guide) st().addAsset({ id: 'face_guide', name: '人脸参考', src: faceGuideImage(), w: 600, h: 600, hash: 'face_guide_v1', kind: 'image' });
      st().patchSettings({ track, space: false });
      st().patchTarget({ asset: 'face_guide' });
    } else {
      const other = Object.values(s.assets).find((a) => a.id !== 'face_guide' && (!a.kind || a.kind === 'image'));
      st().patchSettings({ track });
      if (s.target.asset === 'face_guide') st().patchTarget({ asset: other?.id || '', mindUrl: '', mindHash: '' });
    }
  }
  return (
    <>
      <Section title="识别方式">
        <Row label="游客扫什么">
          <NativeSelect value={scene.settings.track} onChange={(e) => setTrack(e.target.value as 'image' | 'face')}>
            <option value="image">海报 / 图片（后置相机）</option>
            <option value="face">人脸（前置相机，贴纸、头饰）</option>
          </NativeSelect>
        </Row>
        {scene.settings.track === 'face' ? (
          <p className="rounded-2xl bg-brand-50 p-3 text-[11.5px] leading-relaxed text-brand-700">
            画面中间是脸的参考图，宽度 = 15 厘米。物体的 z（高度）就是离脸的距离：眼镜约 0.5，帽子放在头顶 y 约 0.7。实际效果请点右上角「手机预览」用前置相机看。
          </p>
        ) : null}
      </Section>
      <Section title="语言">
        <div className="flex flex-wrap gap-1.5">
          {LANG_KEYS.map((k) => {
            const langs = sceneLangs(scene);
            const on = langs.includes(k);
            const fixed = k === 'zh';
            return (
              <button
                key={k}
                disabled={fixed}
                aria-pressed={on}
                onClick={() => {
                  const next: LangKey[] = on ? langs.filter((x) => x !== k) : [...langs, k];
                  st().patchSettings({ langs: LANG_KEYS.filter((x) => next.includes(x)) });
                  if (on && st().lang === k) st().set({ lang: 'zh' });
                }}
                className={cn('h-8 rounded-lg px-3 text-xs font-medium ring-1 transition', on ? 'bg-primary text-white ring-primary' : 'bg-white text-slate-600 ring-border hover:ring-primary/50', fixed && 'opacity-90')}
              >
                {LANG_NAMES[k]}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">默认中文和英文。勾选的语言会出现在标签文字、讲解编辑和手机端的语言切换里；取消勾选不会删除已经写好的内容。</p>
      </Section>
      <Section title="落地页（进入 AR 之前）">
        <SwitchRow label="使用自定义落地页" hint="关闭时显示默认封面" checked={L.enabled} onChange={(v) => setL({ enabled: v })} />
        {L.enabled ? (
          <>
            <Row label="标题"><Input value={L.title} onChange={(e) => setL({ title: e.target.value })} placeholder={scene.settings.name} /></Row>
            <Row label="简介"><Input value={L.subtitle} onChange={(e) => setL({ subtitle: e.target.value })} placeholder="一句话介绍这个体验" /></Row>
            <Row label="按钮文字"><Input value={L.button} onChange={(e) => setL({ button: e.target.value })} placeholder="打开相机扫描海报" /></Row>
            <Row label="主题色"><input type="color" value={L.theme} className="h-9 w-12 rounded-lg border" onChange={(e) => setL({ theme: e.target.value })} /><span className="text-xs text-muted-foreground">{L.theme}</span></Row>
            <Row label="背景图">
              <NativeSelect value={L.bg} onChange={(e) => setL({ bg: e.target.value })}>
                <option value="">不使用</option>
                {images.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </NativeSelect>
            </Row>
          </>
        ) : null}
      </Section>
      <ShareAccess />
      <Section title="声音与分享">
        <Row label="背景音乐">
          <NativeSelect value={scene.settings.bgm} onChange={(e) => st().patchSettings({ bgm: e.target.value })}>
            <option value="">{audio.length ? '不播放' : '先在素材里上传音频'}</option>
            {audio.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </NativeSelect>
        </Row>
        <SwitchRow label="允许放到地面（空间 AR）" hint="不用海报：游客对准地面或桌面，点一下就把作品放上去。安卓 Chrome、三星浏览器支持，苹果手机会自动隐藏这个按钮" checked={scene.settings.space} onChange={(v) => st().patchSettings({ space: v })} />
        <SwitchRow label="发布后在作品广场展示" hint="关闭后仍可通过链接和二维码打开，只是不出现在广场里" checked={scene.settings.listed} onChange={(v) => st().patchSettings({ listed: v })} />
        <SwitchRow label="手机端显示拍照按钮" hint="游客可以拍下 AR 画面，生成带标题和二维码的分享海报" checked={scene.settings.photo} onChange={(v) => st().patchSettings({ photo: v })} />
      </Section>
    </>
  );
}

function ShareAccess() {
  const scene = useEditorStore((s) => s.scene)!;
  const st = useEditorStore.getState;
  const sh = scene.settings.share, ac = scene.settings.access;
  const images = Object.values(scene.assets).filter((a) => (!a.kind || a.kind === 'image') && a.id !== 'face_guide');
  const [pw, setPw] = useState('');
  const setSh = (p: Partial<typeof sh>) => st().patchSettings({ share: { ...sh, ...p } });
  const setAc = (p: Partial<typeof ac>) => st().patchSettings({ access: { ...ac, ...p } });
  const cover = scene.assets[sh.cover] || scene.assets[scene.target.asset];
  return (
    <>
      <Section title="分享卡片（发到微信、QQ 时显示）">
        <Row label="标题"><Input value={sh.title} placeholder={scene.settings.name} onChange={(e) => setSh({ title: e.target.value })} /></Row>
        <Row label="描述"><Input value={sh.desc} placeholder={scene.settings.landing.subtitle || '扫码体验 AR'} onChange={(e) => setSh({ desc: e.target.value })} /></Row>
        <Row label="封面">
          <NativeSelect value={sh.cover} onChange={(e) => setSh({ cover: e.target.value })}>
            <option value="">使用识别图</option>
            {images.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </NativeSelect>
        </Row>
        <div className="flex gap-3 rounded-xl bg-white p-2.5 ring-1 ring-border">
          {cover ? <img src={cover.src} alt="" className="size-14 shrink-0 rounded-lg object-cover" /> : <div className="size-14 shrink-0 rounded-lg bg-muted" />}
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{sh.title || scene.settings.name}</div>
            <div className="line-clamp-2 text-[11px] text-muted-foreground">{sh.desc || scene.settings.landing.subtitle || '扫码体验 AR'}</div>
          </div>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">发布后用弹窗里的「分享链接」转发，聊天软件会显示这张卡片。微信对非备案域名可能只显示链接，这是平台限制。</p>
      </Section>
      <Section title="访问控制">
        <Row label="访问密码">
          {ac.pwHash ? (
            <>
              <span className="flex-1 text-xs text-emerald-600">已设置密码</span>
              <Button size="sm" variant="ghost" onClick={() => setAc({ pwHash: '' })}>取消密码</Button>
            </>
          ) : (
            <>
              <Input value={pw} type="text" placeholder="不设置则所有人可看" onChange={(e) => setPw(e.target.value)} />
              <Button size="sm" variant="secondary" disabled={pw.trim().length < 3} onClick={async () => { setAc({ pwHash: await hashPassword(pw.trim()) }); setPw(''); }}>设置</Button>
            </>
          )}
        </Row>
        <Row label="开始时间"><Input type="datetime-local" value={ac.start} onChange={(e) => setAc({ start: e.target.value })} /></Row>
        <Row label="结束时间"><Input type="datetime-local" value={ac.end} onChange={(e) => setAc({ end: e.target.value })} /></Row>
        {ac.end ? <Row label="结束提示"><Input value={ac.endText} placeholder="活动已结束，感谢参与" onChange={(e) => setAc({ endText: e.target.value })} /></Row> : null}
        <p className="text-[11px] leading-relaxed text-muted-foreground">密码只保存加密后的结果。纯网页版的限制只能挡住普通游客，懂技术的人仍可能直接读取作品文件；需要严格保密的内容要接后端。修改后要重新发布才会生效。</p>
      </Section>
    </>
  );
}
