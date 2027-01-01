/* 模型接口：演示阶段在浏览器里填 Key 直接调用 */
import { useState } from 'react';
import { CircleCheck, CircleX, Eye, EyeOff, Loader2, RotateCcw, Zap } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn, errMsg } from '@/lib/utils';
import { PRESETS, useModelConfig, useModelStore, type ProviderId } from '@/features/agent/modelStore';
import { pingModel } from '@/features/agent/llm';
import { usePublishStore } from '@/stores/publish';
import { checkRepo } from '@/lib/publish';
import { useSearchParams } from 'react-router-dom';
import { IntegrationPanel } from './IntegrationPage';
import { SyncPanel } from './SyncPanel';

export default function SettingsPage() {
  const cfg = useModelConfig();
  const st = useModelStore();
  const [show, setShow] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const pub = usePublishStore();
  const [sp, setSp] = useSearchParams();
  const tab = (['model', 'publish', 'sync', 'api'].includes(sp.get('tab') || '') ? sp.get('tab') : 'model') as 'model' | 'publish' | 'sync' | 'api';
  const TABS = [['model', '模型接口'], ['publish', '网站发布'], ['sync', '项目同步'], ['api', '接口联调']] as const;
  const [ghTest, setGhTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [ghBusy, setGhBusy] = useState(false);
  const [showGh, setShowGh] = useState(false);
  async function testGh() {
    setGhBusy(true);
    setGhTest(null);
    try {
      const name = await checkRepo(pub);
      setGhTest({ ok: true, text: `可以写入仓库 ${name}` });
    } catch (e) {
      setGhTest({ ok: false, text: errMsg(e) });
    } finally {
      setGhBusy(false);
    }
  }
  async function runTest() {
    setTesting(true);
    setTest(null);
    try {
      const r = await pingModel(cfg);
      setTest({ ok: true, text: `连接成功，用时 ${r.ms} 毫秒${r.reply ? `，模型回复：${r.reply}` : ''}` });
    } catch (e) {
      setTest({ ok: false, text: errMsg(e) });
    } finally {
      setTesting(false);
    }
  }
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-5 pb-10">
        <div className="pt-2">
          <h1 className="text-[28px] font-semibold tracking-tight">设置</h1>
          <div className="mt-4 flex gap-1 rounded-full bg-muted p-1" role="tablist">
            {TABS.map(([k, v]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setSp({ tab: k }, { replace: true })} className={cn('h-9 flex-1 rounded-full text-sm font-medium transition', tab === k ? 'bg-white text-primary shadow-sm' : 'text-slate-600')}>{v}</button>
            ))}
          </div>
        </div>
        {tab === 'api' ? <IntegrationPanel /> : null}
        {tab === 'sync' ? <SyncPanel /> : null}
        {tab === 'model' ? (<>
        <div>
          <h2 className="text-lg font-semibold">模型接口</h2>
          <p className="mt-1 text-sm text-muted-foreground">Agent 通过 OpenAI 兼容接口调用模型。演示阶段由浏览器直接调用，后端上线后把接口地址换成自己的代理即可，前端不用改。</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {(Object.keys(PRESETS) as ProviderId[]).map((id) => (
            <button
              key={id}
              onClick={() => { st.setProvider(id); setTest(null); }}
              className={cn('rounded-3xl bg-white p-4 text-left shadow-soft ring-1 transition', cfg.provider === id ? 'ring-2 ring-primary' : 'ring-border hover:ring-primary/50')}
            >
              <div className="flex items-center gap-2">
                <span className="font-semibold">{PRESETS[id].name}</span>
                {id === 'openai' ? <Badge variant="default">主用</Badge> : id === 'deepseek' ? <Badge variant="muted">预留</Badge> : null}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{PRESETS[id].note}</p>
            </button>
          ))}
        </div>
        <Card className="space-y-4 p-5">
          <div className="space-y-1.5">
            <Label htmlFor="base">接口地址</Label>
            <Input id="base" value={cfg.baseUrl} placeholder="https://api.openai.com/v1" onChange={(e) => st.patch({ baseUrl: e.target.value.trim() })} />
            <p className="text-[11px] text-muted-foreground">国内直连 OpenAI 通常不通，可以换成可用的中转地址。地址要能接收 /chat/completions 请求。</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="model">模型名称</Label>
            <Input id="model" value={cfg.model} placeholder="gpt-6.3" onChange={(e) => st.patch({ model: e.target.value.trim() })} />
            <p className="text-[11px] text-muted-foreground">按你的账号里实际可用的模型名填写。</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="key">API Key</Label>
            <div className="flex gap-2">
              <Input id="key" type={show ? 'text' : 'password'} value={cfg.apiKey} placeholder="sk-..." autoComplete="off" onChange={(e) => st.setKey(e.target.value)} />
              <Button variant="secondary" size="icon" aria-label={show ? '隐藏' : '显示'} onClick={() => setShow(!show)}>{show ? <EyeOff /> : <Eye />}</Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="imgmodel">图片模型（AI 生成素材用）</Label>
            <Input id="imgmodel" value={st.imageModel} placeholder="gpt-image-1" onChange={(e) => st.setImageModel(e.target.value)} />
            <p className="text-[11px] text-muted-foreground">使用同一个接口地址和 Key 调用 /images/generations。</p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3">
            <div className="flex-1">
              <div className="text-sm font-medium">让模型看图片</div>
              <div className="text-xs text-muted-foreground">开启后 Agent 能在识别图上找到地标位置；模型不支持看图时请关闭</div>
            </div>
            <Switch checked={cfg.vision} onCheckedChange={(v) => st.patch({ vision: v })} />
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3">
            <div className="flex-1">
              <div className="text-sm font-medium">在这台设备上记住 Key</div>
              <div className="text-xs text-muted-foreground">关闭后刷新页面需要重新填写。Key 只保存在你自己的浏览器里，不会上传到网站</div>
            </div>
            <Switch checked={st.remember} onCheckedChange={(v) => st.setRemember(v)} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={runTest} disabled={testing}>{testing ? <Loader2 className="animate-spin" /> : <Zap />}测试连接</Button>
            <Button variant="ghost" onClick={() => { st.resetProvider(); setTest(null); }}><RotateCcw />恢复默认地址和模型</Button>
          </div>
          {test ? (
            <div className={cn('flex items-start gap-2 rounded-2xl p-3 text-sm', test.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600')}>
              {test.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0" /> : <CircleX className="mt-0.5 size-4 shrink-0" />}
              {test.text}
            </div>
          ) : null}
        </Card>
        </>) : null}
        {tab === 'publish' ? (<>
        <h2 className="text-lg font-semibold" id="publish">发布到网站（GitHub Pages）</h2>
        <p className="-mt-3 text-sm text-muted-foreground">作品发布后写入仓库的作品文件夹，所有手机扫码都能看到。需要一个只给这个仓库「Contents 读写」权限的令牌。</p>
        <Card className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="gh-owner">用户名</Label><Input id="gh-owner" value={pub.owner} onChange={(e) => pub.patch({ owner: e.target.value.trim() })} /></div>
            <div className="space-y-1.5"><Label htmlFor="gh-repo">仓库</Label><Input id="gh-repo" value={pub.repo} onChange={(e) => pub.patch({ repo: e.target.value.trim() })} /></div>
            <div className="space-y-1.5"><Label htmlFor="gh-branch">分支</Label><Input id="gh-branch" value={pub.branch} onChange={(e) => pub.patch({ branch: e.target.value.trim() })} /></div>
            <div className="space-y-1.5"><Label htmlFor="gh-dir">作品文件夹</Label><Input id="gh-dir" value={pub.dir} onChange={(e) => pub.patch({ dir: e.target.value.trim().replace(/^\/+|\/+$/g, '') || 'works' })} /></div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gh-token">GitHub 令牌</Label>
            <div className="flex gap-2">
              <Input id="gh-token" type={showGh ? 'text' : 'password'} value={pub.token} placeholder="github_pat_..." autoComplete="off" onChange={(e) => pub.patch({ token: e.target.value.trim() })} />
              <Button variant="secondary" size="icon" aria-label={showGh ? '隐藏' : '显示'} onClick={() => setShowGh(!showGh)}>{showGh ? <EyeOff /> : <Eye />}</Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              在 GitHub「Settings → Developer settings → Fine-grained tokens」新建：Repository access 只选这个仓库，Permissions 里 Contents 设为 Read and write。
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3">
            <div className="flex-1">
              <div className="text-sm font-medium">在这台设备上记住令牌</div>
              <div className="text-xs text-muted-foreground">令牌只保存在你的浏览器里</div>
            </div>
            <Switch checked={pub.remember} onCheckedChange={(v) => pub.patch({ remember: v })} />
          </div>
          <Button onClick={testGh} disabled={ghBusy || !pub.token}>{ghBusy ? <Loader2 className="animate-spin" /> : <Zap />}测试仓库权限</Button>
          {ghTest ? (
            <div className={cn('flex items-start gap-2 rounded-2xl p-3 text-sm', ghTest.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600')}>
              {ghTest.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0" /> : <CircleX className="mt-0.5 size-4 shrink-0" />}
              {ghTest.text}
            </div>
          ) : null}
          <p className="text-[11px] text-muted-foreground">作品保存在仓库的 {pub.dir || 'works'}/ 文件夹里，和网站同一个仓库时手机页才能读取到。</p>
        </Card>
        </>) : null}
        {tab === 'model' ? (
        <Card className="p-5 text-xs leading-relaxed text-muted-foreground">
          <b className="text-foreground">注意：</b>浏览器直接调用会把 Key 存在本机，只适合你自己演示，不要把填好 Key 的电脑交给别人用。正式上线时，后端提供一个代理接口（例如 <code>/api/llm/chat/completions</code>），由后端保存 Key，前端只需把接口地址改成代理地址。
        </Card>
        ) : null}
      </div>
    </AppShell>
  );
}
