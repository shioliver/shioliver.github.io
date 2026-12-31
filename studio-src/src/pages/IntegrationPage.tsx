import { useState } from 'react';
import { toast } from 'sonner';
import { CircleCheck, CircleX, Database, Loader2, RefreshCw, Server, Trash2 } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { api } from '@/api';
import { resetMockData } from '@/api/mockApi';
import { env } from '@/config/env';
import { errMsg } from '@/lib/utils';

const ENDPOINTS: [string, string, string, boolean][] = [
  ['POST', '/auth/login', '登录，返回 JWT', false],
  ['GET', '/auth/me', '当前用户', true],
  ['GET', '/scenes', '场景列表', true],
  ['POST', '/scenes', '新建作品（可带完整场景）', true],
  ['GET', '/scenes/{id}', '读取草稿', true],
  ['PUT', '/scenes/{id}', '保存草稿（整份 Scene JSON）', true],
  ['DELETE', '/scenes/{id}', '删除作品', true],
  ['POST', '/scenes/{id}/publish', '发布当前草稿', true],
  ['POST', '/scenes/{id}/assets', '上传图片素材（multipart）', true],
  ['DELETE', '/scenes/{id}/assets/{assetId}', '删除素材', true],
  ['PUT', '/scenes/{id}/target-mind?hash=', '上传识别数据（二进制）', true],
  ['GET', '/scenes/{id}/stats?range=7d', '统计数据', true],
  ['GET', '/public/scenes/{slug}', '手机端读取已发布场景', false],
  ['POST', '/public/events', '手机端埋点', false],
];
const METHOD_COLOR: Record<string, string> = { GET: 'bg-emerald-50 text-emerald-600', POST: 'bg-brand-50 text-primary', PUT: 'bg-amber-50 text-amber-600', DELETE: 'bg-red-50 text-red-500' };

export default function IntegrationPage() {
  return <Navigate to="/settings?tab=api" replace />;
}

export function IntegrationPanel() {
  const [res, setRes] = useState<{ ok: boolean; text: string; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  async function ping() {
    setBusy(true);
    const t0 = performance.now();
    try {
      const list = await api.listScenes();
      setRes({ ok: true, text: `GET /scenes 成功，返回 ${list.length} 个场景`, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      setRes({ ok: false, text: errMsg(e), ms: Math.round(performance.now() - t0) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold">接口联调</h2>
          <p className="text-sm text-muted-foreground">前端只依赖下面这些接口。按 docs/openapi.yaml 实现 FastAPI 后，把 VITE_USE_MOCK 改成 false 即可上线。</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><Database className="size-4" />数据来源</div>
            <div className="mt-1 text-lg font-semibold">{env.useMock ? '演示数据（浏览器本地）' : '后端 API'}</div>
            <Badge variant={env.useMock ? 'warning' : 'success'} className="mt-2">VITE_USE_MOCK={String(env.useMock)}</Badge>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><Server className="size-4" />接口地址</div>
            <div className="mt-1 font-mono text-sm font-semibold break-all">{env.apiBase}</div>
            <div className="mt-2 text-[11px] text-muted-foreground">VITE_API_BASE_URL</div>
          </Card>
          <Card className="p-5">
            <div className="text-xs text-muted-foreground">登录 / 路由</div>
            <div className="mt-1 text-lg font-semibold">{env.authRequired ? '需要登录' : '免登录'} · {env.routerMode}</div>
            <div className="mt-2 text-[11px] text-muted-foreground">VITE_AUTH_REQUIRED · VITE_ROUTER</div>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>连接测试</CardTitle>
            <div className="flex gap-2">
              {env.useMock ? (
                <Button variant="destructive" size="sm" onClick={async () => { await resetMockData(); toast.success('已清空演示数据，刷新后恢复初始场景'); }}><Trash2 />清空演示数据</Button>
              ) : null}
              <Button size="sm" onClick={ping} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}测试</Button>
            </div>
          </CardHeader>
          <CardContent className="pt-3">
            {res ? (
              <div className={`flex items-center gap-2 rounded-2xl p-3 text-sm ${res.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                {res.ok ? <CircleCheck className="size-4" /> : <CircleX className="size-4" />}
                {res.text}（{res.ms} ms）
              </div>
            ) : <p className="text-xs text-muted-foreground">点「测试」检查后端是否可用</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>接口清单</CardTitle><span className="text-xs text-muted-foreground">前缀 {env.apiBase}</span></CardHeader>
          <CardContent className="pt-3">
            <div className="divide-y rounded-2xl ring-1 ring-border">
              {ENDPOINTS.map(([m, path, desc, auth]) => (
                <div key={m + path} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className={`w-16 rounded-full px-2 py-0.5 text-center text-[11px] font-bold ${METHOD_COLOR[m]}`}>{m}</span>
                  <code className="min-w-0 flex-1 truncate text-xs">{path}</code>
                  <span className="hidden text-xs text-muted-foreground sm:block">{desc}</span>
                  <Badge variant={auth ? 'soft' : 'muted'}>{auth ? 'JWT' : '公开'}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
