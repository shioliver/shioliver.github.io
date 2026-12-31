/* 体验设置：落地页、背景音乐、拍照分享 */
import { useEditorStore } from '@/stores/editor';
import { Input, NativeSelect } from '@/components/ui/input';
import type { Landing } from '@/types/scene';
import { Row, Section, SwitchRow } from './fields';

export function ExperienceSettings() {
  const scene = useEditorStore((s) => s.scene)!;
  const st = useEditorStore.getState;
  const L = scene.settings.landing;
  const setL = (p: Partial<Landing>) => st().patchSettings({ landing: { ...L, ...p } });
  const audio = Object.values(scene.assets).filter((a) => a.kind === 'audio');
  const images = Object.values(scene.assets).filter((a) => !a.kind || a.kind === 'image');
  return (
    <>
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
      <Section title="声音与分享">
        <Row label="背景音乐">
          <NativeSelect value={scene.settings.bgm} onChange={(e) => st().patchSettings({ bgm: e.target.value })}>
            <option value="">{audio.length ? '不播放' : '先在素材里上传音频'}</option>
            {audio.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </NativeSelect>
        </Row>
        <SwitchRow label="允许放到地面（空间 AR）" hint="不用海报：游客对准地面或桌面，点一下就把作品放上去。安卓 Chrome、三星浏览器支持，苹果手机会自动隐藏这个按钮" checked={scene.settings.space} onChange={(v) => st().patchSettings({ space: v })} />
        <SwitchRow label="手机端显示拍照按钮" hint="游客可以拍下 AR 画面，生成带标题和二维码的分享海报" checked={scene.settings.photo} onChange={(v) => st().patchSettings({ photo: v })} />
      </Section>
    </>
  );
}
