import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { BrandLogo } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { useLogin } from '@/hooks/api';
import { useAuthStore } from '@/stores/auth';
import { env } from '@/config/env';
import { errMsg } from '@/lib/utils';

export default function LoginPage() {
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const login = useLogin();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await login.mutateAsync({ username, password });
      useAuthStore.getState().login(r.access_token, r.user);
      nav(loc.state?.from || '/', { replace: true });
    } catch (er) {
      toast.error(errMsg(er));
    }
  }
  return (
    <div className="bg-dots grid min-h-dvh place-items-center p-6">
      <Card className="w-full max-w-sm p-7">
        <BrandLogo />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">登录管理端</h1>
        <p className="mt-1 text-sm text-muted-foreground">{env.useMock ? '演示模式：任意账号即可登录' : '使用后台分配的账号登录'}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="space-y-1.5"><Label htmlFor="u">账号</Label><Input id="u" value={username} onChange={(e) => setU(e.target.value)} autoComplete="username" /></div>
          <div className="space-y-1.5"><Label htmlFor="p">密码</Label><Input id="p" type="password" value={password} onChange={(e) => setP(e.target.value)} autoComplete="current-password" /></div>
          <Button className="w-full" size="lg" disabled={login.isPending}>{login.isPending ? <Loader2 className="animate-spin" /> : null}登录</Button>
        </form>
      </Card>
    </div>
  );
}
